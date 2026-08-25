"""
Clinical Documents API — Two-Way mutual document & report sharing between Patients and Doctors.
"""
import io
import logging
from urllib.parse import quote

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy import select, or_, and_, desc
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbDep
from app.core.exceptions import forbidden_error, not_found_error, bad_request_error
from app.models.clinical_document import ClinicalDocument
from app.models.networks import PatientDoctorNetwork, PatientCaretakerNetwork
from app.models.patient_profile import PatientProfile
from app.models.doctor_profile import DoctorProfile
from app.models.caretaker_profile import CaretakerProfile
from app.models.user import User
from app.models.enums import UserRole, ConnectionStatus
from app.schemas.clinical_document import ClinicalDocumentOut, ClinicalDocumentType
from app.services.storage.service import get_storage_service
from app.services.storage.validator import validate_doctor_bytes, sanitize_filename
from app.services.notification import dispatch_notification

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/clinical-documents", tags=["📄 Clinical Document Hub"])


async def _verify_active_connection(db: DbDep, patient_user_id: int, doctor_user_id: int) -> bool:
    """Verify that an active connection exists between the patient and doctor user IDs."""
    patient_res = await db.execute(select(PatientProfile.id).where(PatientProfile.user_id == patient_user_id))
    patient_profile_id = patient_res.scalar_one_or_none()

    doctor_res = await db.execute(select(DoctorProfile.id).where(DoctorProfile.user_id == doctor_user_id))
    doctor_profile_id = doctor_res.scalar_one_or_none()

    if not patient_profile_id or not doctor_profile_id:
        return False

    query = select(PatientDoctorNetwork).where(
        PatientDoctorNetwork.patient_id == patient_profile_id,
        PatientDoctorNetwork.doctor_id == doctor_profile_id,
        PatientDoctorNetwork.relationship_status == ConnectionStatus.ACTIVE,
    )
    result = await db.execute(query)
    return result.scalar_one_or_none() is not None


@router.post(
    "/upload",
    response_model=ClinicalDocumentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and share a clinical document or report",
    description="Securely upload a PDF or image document to share mutually between a connected Patient and Doctor.",
)
async def upload_clinical_document(
    current_user: CurrentUser,
    db: DbDep,
    background_tasks: BackgroundTasks,
    patient_id: int = Form(...),
    doctor_id: int = Form(...),
    title: str = Form(..., min_length=2, max_length=255),
    document_type: str = Form("CONSULTATION_NOTE"),
    notes: str | None = Form(None),
    file: UploadFile = File(...),
):
    # 1. Authorization Guard: Current user must be the patient or doctor
    is_patient = current_user.id == patient_id
    is_doctor = current_user.id == doctor_id

    if not (is_patient or is_doctor):
        raise forbidden_error("You can only exchange documents for yourself or your connected clinical counterpart.")

    # 2. Connection Check
    is_connected = await _verify_active_connection(db, patient_id, doctor_id)
    if not is_connected:
        raise forbidden_error("An active patient-doctor care connection is required to share documents.")

    # 3. Read and validate raw bytes (PDF, JPEG, PNG, WEBP up to 15MB)
    raw_data = await file.read()
    if not raw_data:
        raise bad_request_error("EMPTY_FILE", "Uploaded document cannot be empty.")

    clean_bytes, sanitized_name, mime_type = validate_doctor_bytes(raw_data, file.filename or "document.pdf")

    # 4. Save to Storage
    storage = get_storage_service()
    storage_key = storage.save_clinical_document(clean_bytes, sanitized_name)

    # 5. Persist Database Record
    uploaded_role = "PATIENT" if is_patient else "DOCTOR"
    doc = ClinicalDocument(
        patient_id=patient_id,
        doctor_id=doctor_id,
        uploaded_by_user_id=current_user.id,
        uploaded_by_role=uploaded_role,
        title=title.strip(),
        document_type=document_type.strip(),
        file_path=storage_key,
        file_name=sanitized_name,
        file_size_bytes=len(clean_bytes),
        mime_type=mime_type,
        notes=notes.strip() if notes else None,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    storage.clear_pending()

    # 6. Fetch user names for output model
    patient_res = await db.execute(select(User).where(User.id == patient_id))
    patient_user = patient_res.scalar_one_or_none()

    doctor_res = await db.execute(select(User).where(User.id == doctor_id))
    doctor_user = doctor_res.scalar_one_or_none()

    # 7. Notify recipient in background
    recipient_user = doctor_user if is_patient else patient_user
    if recipient_user:
        sender_name = current_user.full_name or "Your healthcare partner"
        background_tasks.add_task(
            dispatch_notification,
            recipient_user,
            f"New Document from {sender_name}",
            f"'{title.strip()}' has been shared with you.",
        )

    out = ClinicalDocumentOut.model_validate(doc)
    out.uploader_name = current_user.full_name
    out.patient_name = patient_user.full_name if patient_user else None
    out.doctor_name = doctor_user.full_name if doctor_user else None
    return out


@router.get(
    "/patient/{patient_id}",
    response_model=list[ClinicalDocumentOut],
    summary="List mutual documents for a patient",
    description="Retrieve all clinical documents and shared reports between the patient and their connected doctor(s).",
)
async def list_patient_documents(
    patient_id: int,
    current_user: CurrentUser,
    db: DbDep,
    doctor_id: int | None = None,
):
    # Guard: Must be the patient, an approved connected doctor, or an authorized caretaker
    if current_user.id != patient_id:
        if current_user.role == UserRole.DOCTOR:
            is_connected = await _verify_active_connection(db, patient_id, current_user.id)
            if not is_connected:
                raise forbidden_error("You do not have clinical access to this patient's records.")
        elif current_user.role == UserRole.CARETAKER:
            pat_res = await db.execute(select(PatientProfile.id).where(PatientProfile.user_id == patient_id))
            pat_pid = pat_res.scalar_one_or_none()
            ct_res = await db.execute(select(CaretakerProfile.id).where(CaretakerProfile.user_id == current_user.id))
            ct_pid = ct_res.scalar_one_or_none()
            if not pat_pid or not ct_pid:
                raise forbidden_error("You do not have caretaker access to this patient's records.")

            res = await db.execute(
                select(PatientCaretakerNetwork).where(
                    PatientCaretakerNetwork.patient_id == pat_pid,
                    PatientCaretakerNetwork.caretaker_id == ct_pid,
                    PatientCaretakerNetwork.relationship_status == ConnectionStatus.ACTIVE,
                )
            )
            if not res.scalar_one_or_none():
                raise forbidden_error("You do not have caretaker access to this patient's records.")
        else:
            raise forbidden_error("Access denied.")

    query = select(ClinicalDocument).where(ClinicalDocument.patient_id == patient_id)
    if doctor_id:
        query = query.where(ClinicalDocument.doctor_id == doctor_id)
    elif current_user.role == UserRole.DOCTOR:
        query = query.where(ClinicalDocument.doctor_id == current_user.id)

    query = query.order_by(desc(ClinicalDocument.created_at))
    result = await db.execute(query)
    documents = result.scalars().all()

    # Enrich outputs with user names
    user_ids = {d.patient_id for d in documents} | {d.doctor_id for d in documents} | {d.uploaded_by_user_id for d in documents}
    users_by_id = {}
    if user_ids:
        users_res = await db.execute(select(User).where(User.id.in_(user_ids)))
        users_by_id = {u.id: u.full_name for u in users_res.scalars().all()}

    output_list: list[ClinicalDocumentOut] = []
    for d in documents:
        out = ClinicalDocumentOut.model_validate(d)
        out.uploader_name = users_by_id.get(d.uploaded_by_user_id)
        out.patient_name = users_by_id.get(d.patient_id)
        out.doctor_name = users_by_id.get(d.doctor_id)
        output_list.append(out)

    return output_list


@router.get(
    "/{document_id}/download",
    summary="Download or stream a clinical document",
    description="Stream a clinical document attachment with role-based access verification.",
)
async def download_clinical_document(
    document_id: int,
    current_user: CurrentUser,
    db: DbDep,
    inline: bool = False,
):
    query = select(ClinicalDocument).where(ClinicalDocument.id == document_id)
    result = await db.execute(query)
    doc = result.scalar_one_or_none()
    if not doc:
        raise not_found_error("DOCUMENT_NOT_FOUND", "Clinical document not found.")

    # Guard: Must be the patient, the doctor, or an authorized caretaker
    is_patient = current_user.id == doc.patient_id
    is_doctor = current_user.id == doc.doctor_id
    if not (is_patient or is_doctor):
        # Caretaker check
        if current_user.role == UserRole.CARETAKER:
            from app.models.networks import PatientCaretakerNetwork
            res = await db.execute(
                select(PatientCaretakerNetwork).where(
                    PatientCaretakerNetwork.patient_id == doc.patient_id,
                    PatientCaretakerNetwork.caretaker_id == current_user.id,
                    PatientCaretakerNetwork.is_active == True,
                )
            )
            if not res.scalar_one_or_none():
                raise forbidden_error("Access denied.")
        else:
            raise forbidden_error("Access denied.")

    storage = get_storage_service()
    if not storage.exists(doc.file_path):
        raise not_found_error("FILE_NOT_FOUND", "Underlying document file could not be located in storage.")

    file_bytes = storage.read(doc.file_path)
    safe_name = sanitize_filename(doc.file_name or "clinical-document.pdf")
    encoded_filename = quote(safe_name)
    disposition_type = "inline" if inline else "attachment"

    return StreamingResponse(
        io.BytesIO(file_bytes),
        media_type=doc.mime_type or "application/octet-stream",
        headers={
            "Content-Disposition": f"{disposition_type}; filename=\"{safe_name}\"; filename*=UTF-8''{encoded_filename}",
            "Content-Length": str(len(file_bytes)),
            "Cache-Control": "public, max-age=3600",
        },
    )


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a clinical document",
    description="Delete a document record. Only the uploader can delete their uploaded document.",
)
async def delete_clinical_document(
    document_id: int,
    current_user: CurrentUser,
    db: DbDep,
):
    query = select(ClinicalDocument).where(ClinicalDocument.id == document_id)
    result = await db.execute(query)
    doc = result.scalar_one_or_none()
    if not doc:
        raise not_found_error("DOCUMENT_NOT_FOUND", "Clinical document not found.")

    if doc.uploaded_by_user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise forbidden_error("Only the document uploader can remove this record.")

    storage = get_storage_service()
    if storage.exists(doc.file_path):
        storage.delete(doc.file_path)

    await db.delete(doc)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
