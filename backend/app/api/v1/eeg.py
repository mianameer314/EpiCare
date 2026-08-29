"""
EEG routes — upload, session lifecycle, and analysis (async).

The analyze endpoint runs the full pipeline (validate → preprocess → infer)
synchronously per request for the FYP; the session status column keeps every
step observable so a future background-task refactor is drop-in.
"""
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import CurrentUser, DbDep, TargetPatientIdForRead, TargetPatientIdForDiagnosticUpload
from app.core.exceptions import forbidden_error, not_found_error
from app.models.doctor_profile import DoctorProfile
from app.models.patient_profile import PatientProfile
from app.models.networks import PatientDoctorNetwork
from app.models.enums import ConnectionStatus, UserRole
from app.rate_limit import UPLOAD_LIMIT
from app.schemas.eeg_session import AnalysisJobOut, EegSessionList, EegSessionOut
from app.schemas.prediction import PredictionOut
from app.services import eeg_session as session_service
from app.services.storage.service import get_storage_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/eeg")


@router.post(
    "/upload",
    tags=['🤒 Patient - Diagnostics', '👨\u200d⚕️ Doctor - Diagnostics'],
    response_model=EegSessionOut,
    status_code=201,
    dependencies=[Depends(UPLOAD_LIMIT)],
    summary="Upload EEG recording",
    description="Upload an EEG file (EDF/CSV format) to create a new analysis session. Returns the created session details. Rate limits apply.",
    responses={
        400: {"description": "Bad Request - Invalid file format or file too large"},
        401: {"description": "Unauthorized"},
        429: {"description": "Too Many Requests - Upload rate limit exceeded"},
    },
)
async def upload_eeg(
    target_user_id: TargetPatientIdForDiagnosticUpload,
    current_user: CurrentUser,
    db: DbDep,
    file: UploadFile = File(...),
    metadata: str | None = Form(None),
    is_shared_with_patient: bool = Form(True),
):
    """Upload an EEG file (EDF/CSV) and create an analysis session."""
    return await session_service.create_upload_session(
        db, target_user_id, file, uploaded_by_user_id=current_user.id, is_shared_with_patient=is_shared_with_patient
    )


from datetime import date, datetime, time
from app.api.pagination import PaginationParams, get_pagination_params, get_total_count, apply_pagination, create_paginated_response
from app.schemas.common import PaginatedResponse
from app.models.eeg_session import EegSession
from app.models.prediction import Prediction
from app.models.enums import UserRole
from app.core.exceptions import forbidden_error
from pydantic import BaseModel
from sqlalchemy import select, or_


class EegVisibilityUpdate(BaseModel):
    is_shared_with_patient: bool


@router.get(
    "/sessions",
    tags=['🤒 Patient - Diagnostics', '👨\u200d⚕️ Doctor - Diagnostics'],
    response_model=PaginatedResponse[EegSessionOut],
    summary="List EEG sessions",
    description="Retrieve a paginated list of all EEG sessions uploaded by the current authenticated user.",
    responses={
        401: {"description": "Unauthorized"},
    },
)
async def list_eeg_sessions(
    target_user_id: TargetPatientIdForRead,
    current_user: CurrentUser,
    db: DbDep,
    params: PaginationParams = Depends(get_pagination_params),
    start_date: date | None = None,
    end_date: date | None = None,
    status: str | None = None
):
    """Paginated list of the current user's EEG sessions."""
    query = select(EegSession).where(EegSession.user_id == target_user_id)
    
    # If requester is a patient or caretaker, filter to only shared sessions
    if current_user.role in (UserRole.PATIENT, UserRole.CARETAKER):
        query = query.where(
            or_(
                EegSession.is_shared_with_patient == True,
                EegSession.uploaded_by_user_id == current_user.id,
            )
        )

    if start_date:
        query = query.where(EegSession.created_at >= datetime.combine(start_date, time.min))
    if end_date:
        query = query.where(EegSession.created_at <= datetime.combine(end_date, time.max))
    if status:
        query = query.where(EegSession.status == status)
        
    if params.sort_by and hasattr(EegSession, params.sort_by):
        column = getattr(EegSession, params.sort_by)
        query = query.order_by(column.asc() if params.sort_order.lower() == "asc" else column.desc())
    else:
        query = query.order_by(EegSession.created_at.desc())
        
    total = await get_total_count(db, query)
    query = apply_pagination(query, params.skip, params.limit)
    result = await db.execute(query)
    items = result.scalars().all()
    
    return create_paginated_response(items, total, params.skip, params.limit)


@router.patch(
    "/sessions/{session_id}/visibility",
    tags=['👨\u200d⚕️ Doctor - Diagnostics'],
    response_model=EegSessionOut,
    summary="Toggle EEG patient visibility",
    description="Allow a physician or administrator to toggle whether an EEG session is visible to the patient.",
)
async def update_eeg_visibility(
    session_id: int,
    body: EegVisibilityUpdate,
    current_user: CurrentUser,
    db: DbDep,
):
    if current_user.role not in (UserRole.DOCTOR, UserRole.ADMIN):
        raise forbidden_error("Only physicians and administrators can adjust diagnostic visibility.")

    query = select(EegSession).where(EegSession.id == session_id)
    result = await db.execute(query)
    session = result.scalar_one_or_none()
    if not session:
        raise not_found_error("SESSION_NOT_FOUND", "EEG session not found.")

    # Object-level authorization: ensure doctor is connected to the patient who owns this session
    if current_user.role == UserRole.DOCTOR:
        doctor_prof_res = await db.execute(select(DoctorProfile).where(DoctorProfile.user_id == current_user.id))
        doctor_profile = doctor_prof_res.scalar_one_or_none()
        if not doctor_profile:
            raise forbidden_error("Doctor profile not found.")

        patient_prof_res = await db.execute(select(PatientProfile).where(PatientProfile.user_id == session.user_id))
        patient_profile = patient_prof_res.scalar_one_or_none()
        if not patient_profile:
            raise forbidden_error("Patient profile not found.")

        net_res = await db.execute(
            select(PatientDoctorNetwork).where(
                PatientDoctorNetwork.doctor_id == doctor_profile.id,
                PatientDoctorNetwork.patient_id == patient_profile.id,
                PatientDoctorNetwork.relationship_status == ConnectionStatus.ACTIVE
            )
        )
        if not net_res.scalar_one_or_none():
            raise forbidden_error("You do not have an active clinical connection with the patient who owns this EEG session.")

    session.is_shared_with_patient = body.is_shared_with_patient
    await db.commit()
    await db.refresh(session)
    return session


@router.get(
    "/sessions/{session_id}",
    tags=['🤒 Patient - Diagnostics', '👨\u200d⚕️ Doctor - Diagnostics'],
    response_model=EegSessionOut,
    summary="Get session details",
    description="Retrieve the details, validation result, and status pipeline for a single EEG session.",
    responses={
        401: {"description": "Unauthorized"},
        404: {"description": "Not Found - Session does not exist or belongs to another user"},
    },
)
async def get_eeg_session(
    session_id: int,
    target_user_id: TargetPatientIdForRead,
    db: DbDep,
):
    """Get a single session with its validation result and status."""
    session = await session_service.get_session(db, session_id, target_user_id)
    if session is None:
        raise not_found_error("EEG session")
    return session


@router.delete(
    "/sessions/{session_id}",
    tags=['🤒 Patient - Diagnostics', '👨‍⚕️ Doctor - Diagnostics'],
    status_code=204,
    summary="Delete EEG session",
    description="Delete an EEG recording session, associated predictions, and remove its stored file.",
    responses={
        204: {"description": "Session deleted successfully"},
        401: {"description": "Unauthorized"},
        404: {"description": "Not Found - Session does not exist or belongs to another user"},
    },
)
async def delete_eeg_session(
    session_id: int,
    target_user_id: TargetPatientIdForDiagnosticUpload,
    db: DbDep,
):
    """Delete a single EEG session."""
    deleted = await session_service.delete_session(db, session_id, target_user_id)
    if not deleted:
        raise not_found_error("EEG session")
    return None


@router.post(
    "/sessions/{session_id}/analyze",
    tags=['🤒 Patient - Diagnostics', '👨‍⚕️ Doctor - Diagnostics'],
    response_model=PredictionOut | AnalysisJobOut,
    summary="Analyze EEG session",
    description="Trigger the full AI analysis pipeline for the given session. In background mode, acknowledges immediately (HTTP 202/200) and delegates processing to the background worker queue.",
    responses={
        200: {"description": "Successful Analysis or Job Acknowledgment"},
        400: {"description": "Bad Request - Session already analyzed, or file invalid"},
        401: {"description": "Unauthorized"},
        404: {"description": "Not Found - Session does not exist or belongs to another user"},
        409: {"description": "Conflict - Session not analyzable"},
        500: {"description": "Internal Server Error - ML pipeline failed"},
    },
)
async def analyze_eeg_session(
    session_id: int,
    target_user_id: TargetPatientIdForDiagnosticUpload,
    db: DbDep,
    background_tasks: BackgroundTasks,
    background: bool = Query(False, description="Run pipeline in asynchronous background worker"),
):
    """Run the analysis pipeline (supports both async background worker and sync return)."""
    if background:
        return await session_service.enqueue_session_analysis(db, target_user_id, session_id, background_tasks)
    return await session_service.analyze_session(db, target_user_id, session_id)


@router.post(
    "/sessions/{session_id}/cancel",
    tags=['🤒 Patient - Diagnostics', '👨‍⚕️ Doctor - Diagnostics'],
    response_model=EegSessionOut,
    summary="Cancel in-progress EEG analysis",
    description="Cancel an active or queued EEG analysis session and reset its status to UPLOADED.",
    responses={
        200: {"description": "Analysis cancelled and session reset"},
        401: {"description": "Unauthorized"},
        404: {"description": "Not Found - Session does not exist or belongs to another user"},
    },
)
async def cancel_eeg_session_analysis(
    session_id: int,
    target_user_id: TargetPatientIdForDiagnosticUpload,
    db: DbDep,
):
    """Cancel analysis and revert session to UPLOADED."""
    return await session_service.cancel_session_analysis(db, target_user_id, session_id)


@router.get(
    "/sessions/{session_id}/spectrogram",
    tags=['🤒 Patient - Diagnostics', '👨\u200d⚕️ Doctor - Diagnostics'],
    summary="Get session spectrogram",
    description="Download or serve the generated spectrogram PNG image for a processed EEG session.",
    responses={
        200: {"description": "Successful Response - Returns an image/png file", "content": {"image/png": {}}},
        401: {"description": "Unauthorized"},
        404: {"description": "Not Found - Session or spectrogram does not exist"},
    },
)
async def get_session_spectrogram(
    session_id: int,
    target_user_id: TargetPatientIdForRead,
    db: DbDep,
):
    """Serve the stored spectrogram image for a session (if generated)."""
    session = await session_service.get_session(db, session_id, target_user_id)
    if session is None:
        raise not_found_error("EEG session")

    storage = get_storage_service()
    key = f"spectrograms/session_{session_id}.png"
    if not storage.exists(key):
        if not storage.exists(session.stored_path):
            raise not_found_error("EEG file")

        from app.ml.model_loader import get_model_loader
        from app.services.eeg_session import _read_and_validate, generate_spectrogram_image
        from app.services.eeg_preprocessing import preprocess_eeg

        loader = get_model_loader()
        if not loader.is_ready or loader.package is None:
            logger.warning("spectrogram_model_unavailable", extra={"session_id": session_id})
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="EEG model is temporarily unavailable for spectrogram generation",
            )

        try:
            file_bytes = storage.read(session.stored_path)
            validated = await _read_and_validate(db, session, file_bytes)
            preprocessed = await preprocess_eeg(
                validated.data,
                validated.sampling_rate,
                validated.channel_labels,
                str(loader.package.root),
            )
            spec_bytes = generate_spectrogram_image(preprocessed.model_inputs)
            storage.save_spectrogram(spec_bytes, session.id)
        except HTTPException:
            raise
        except Exception as exc:
            logger.error("spectrogram_generation_failed for session %s: %s", session_id, exc)
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"EEG session cannot produce a spectrogram: {str(exc)}",
            )

    if not storage.exists(key):
        raise not_found_error("Spectrogram")

    image_bytes = storage.read(key)
    return Response(content=image_bytes, media_type="image/png")


@router.get(
    "/sessions/{session_id}/predictions",
    tags=['🤒 Patient - Diagnostics', '👨\u200d⚕️ Doctor - Diagnostics'],
    response_model=PaginatedResponse[PredictionOut],
    summary="List session predictions",
    description="Retrieve a paginated list of all AI predictions associated with this session.",
    responses={
        401: {"description": "Unauthorized"},
        404: {"description": "Not Found - Session does not exist"},
    },
)
async def get_session_predictions(
    session_id: int,
    target_user_id: TargetPatientIdForRead,
    db: DbDep,
    params: PaginationParams = Depends(get_pagination_params),
):
    """Return all predictions for a session."""
    session = await session_service.get_session(db, session_id, target_user_id)
    if session is None:
        raise not_found_error("EEG session")

    query = select(Prediction).where(Prediction.session_id == session_id)
    if params.sort_by and hasattr(Prediction, params.sort_by):
        column = getattr(Prediction, params.sort_by)
        query = query.order_by(column.asc() if params.sort_order.lower() == "asc" else column.desc())
    else:
        query = query.order_by(Prediction.created_at.desc())
        
    total = await get_total_count(db, query)
    query = apply_pagination(query, params.skip, params.limit)
    result = await db.execute(query)
    items = result.scalars().all()
    
    return create_paginated_response(items, total, params.skip, params.limit)


@router.get(
    "/model-status",
    tags=['🤖 Machine Learning'],
    summary="Get AI Model Status",
    description="Check whether the active seizure classification model is loaded or awaiting weights deployment.",
)
async def get_eeg_model_status():
    """Returns the current loading and deployment status of the EEG seizure ML model."""
    from app.ml.model_loader import get_model_loader
    loader = get_model_loader()
    return {
        "ready": loader.is_ready,
        "status": "LOADED" if loader.is_ready else "TRAINING_PENDING",
        "version": loader.version or "v1-pending",
        "message": "AI neural model loaded and ready for inference." if loader.is_ready else "AI model weights pending deployment in models directory.",
    }

