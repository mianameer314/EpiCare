import io
import uuid
import pytest
from fastapi.testclient import TestClient
from app.models.enums import UserRole
from app.models.user import User
from app.models.doctor_profile import DoctorProfile
from app.models.patient_profile import PatientProfile
from app.models.networks import PatientDoctorNetwork
from app.models.eeg_session import EegSession
from app.db.session import TestSessionLocal
from sqlalchemy import select


def _create_verified_user(client: TestClient, role: str, email_prefix: str) -> tuple[dict, int]:
    """Helper to create and verify a user for testing."""
    import asyncio
    from datetime import datetime, timezone
    unique_phone = f"+923{str(uuid.uuid4().int)[:9]}"
    email = f"{email_prefix}_{uuid.uuid4().hex[:6]}@example.com"
    
    payload = {
        "email": email,
        "password": "supersecret123",
        "full_name": f"Test {role}",
        "phone_number": unique_phone,
        "role": role,
    }
    if role == "DOCTOR":
        payload["pmdc_number"] = f"PMDC-{str(uuid.uuid4().int)[:6]}"

    reg = client.post("/api/v1/auth/register", json=payload)
    assert reg.status_code == 201, reg.text

    user_id = None
    async def promote_user():
        nonlocal user_id
        async with TestSessionLocal() as session:
            from app.models.pending_registration import PendingRegistration
            res = await session.execute(select(PendingRegistration).where(PendingRegistration.email == email))
            pending = res.scalar_one_or_none()
            if pending:
                user = User(
                    email=pending.email,
                    password_hash=pending.password_hash,
                    phone_number=pending.phone_number,
                    full_name=pending.full_name,
                    role=UserRole(role),
                    is_active=True,
                    is_email_verified=True,
                    is_phone_verified=True,
                )
                session.add(user)
                await session.flush()
                user_id = user.id
                if user.role == UserRole.PATIENT:
                    session.add(PatientProfile(user_id=user.id, date_of_birth=datetime.now(timezone.utc).date()))
                elif user.role == UserRole.DOCTOR:
                    session.add(DoctorProfile(user_id=user.id, pmdc_number=pending.pmdc_number, specialty="Neurology", is_pmdc_verified=True))
                await session.delete(pending)
            else:
                res2 = await session.execute(select(User).where(User.email == email))
                user = res2.scalar_one()
                user_id = user.id
            await session.commit()

    asyncio.run(promote_user())

    login = client.post("/api/v1/auth/login", json={"email": email, "password": "supersecret123"})
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    return headers, user_id


def _connect_patient_and_doctor(patient_user_id: int, doctor_user_id: int):
    import asyncio
    from app.models.enums import ConnectionStatus
    async def make_connection():
        async with TestSessionLocal() as session:
            pat_res = await session.execute(select(PatientProfile.id).where(PatientProfile.user_id == patient_user_id))
            patient_profile_id = pat_res.scalar_one()
            doc_res = await session.execute(select(DoctorProfile.id).where(DoctorProfile.user_id == doctor_user_id))
            doctor_profile_id = doc_res.scalar_one()

            conn = PatientDoctorNetwork(
                patient_id=patient_profile_id,
                doctor_id=doctor_profile_id,
                relationship_status=ConnectionStatus.ACTIVE,
            )
            session.add(conn)
            await session.commit()
    asyncio.run(make_connection())


def test_clinical_documents_mutual_sharing(client: TestClient):
    # 1. Setup Patient and Connected Doctor
    pat_headers, patient_id = _create_verified_user(client, "PATIENT", "pat_doc_test")
    doc_headers, doctor_id = _create_verified_user(client, "DOCTOR", "dr_doc_test")
    _connect_patient_and_doctor(patient_id, doctor_id)

    # 2. Doctor uploads a consultation note for patient
    fake_pdf = io.BytesIO(b"%PDF-1.4 Fake consultation report contents for testing")
    upload_res = client.post(
        "/api/v1/clinical-documents/upload",
        headers=doc_headers,
        data={
            "patient_id": str(patient_id),
            "doctor_id": str(doctor_id),
            "title": "Initial Neurological Assessment",
            "document_type": "CONSULTATION_NOTE",
            "notes": "Patient presented with focal aware seizures.",
        },
        files={"file": ("assessment.pdf", fake_pdf, "application/pdf")},
    )
    assert upload_res.status_code == 201, upload_res.text
    doc_data = upload_res.json()
    assert doc_data["title"] == "Initial Neurological Assessment"
    assert doc_data["uploaded_by_role"] == "DOCTOR"
    doc_id = doc_data["id"]

    # 3. Patient views their documents list and verifies the doctor's document is there
    list_res = client.get(f"/api/v1/clinical-documents/patient/{patient_id}", headers=pat_headers)
    assert list_res.status_code == 200
    docs = list_res.json()
    assert len(docs) >= 1
    found = next((d for d in docs if d["id"] == doc_id), None)
    assert found is not None
    assert found["title"] == "Initial Neurological Assessment"

    # 4. Patient downloads the PDF attachment
    dl_res = client.get(f"/api/v1/clinical-documents/{doc_id}/download", headers=pat_headers)
    assert dl_res.status_code == 200
    assert b"%PDF-1.4" in dl_res.content

    # 5. Patient uploads an external MRI scan for the doctor
    fake_mri = io.BytesIO(b"%PDF-1.4 External Brain MRI Scan 1.5 Tesla")
    pat_upload_res = client.post(
        "/api/v1/clinical-documents/upload",
        headers=pat_headers,
        data={
            "patient_id": str(patient_id),
            "doctor_id": str(doctor_id),
            "title": "Hospital Brain MRI 2026",
            "document_type": "EXTERNAL_LAB_MRI",
        },
        files={"file": ("brain_mri.pdf", fake_mri, "application/pdf")},
    )
    assert pat_upload_res.status_code == 201
    pat_doc_id = pat_upload_res.json()["id"]

    # 6. Doctor views documents and sees patient's uploaded MRI
    doc_list_res = client.get(f"/api/v1/clinical-documents/patient/{patient_id}", headers=doc_headers)
    assert doc_list_res.status_code == 200
    doc_view_items = doc_list_res.json()
    assert any(d["id"] == pat_doc_id for d in doc_view_items)


def test_unconnected_doctor_access_rejected(client: TestClient):
    # Setup Patient and UNCONNECTED Doctor
    pat_headers, patient_id = _create_verified_user(client, "PATIENT", "pat_unconn")
    other_doc_headers, other_doc_id = _create_verified_user(client, "DOCTOR", "dr_unconn")

    # Unconnected doctor attempts to list patient's clinical documents -> 403
    unauth_list = client.get(f"/api/v1/clinical-documents/patient/{patient_id}", headers=other_doc_headers)
    assert unauth_list.status_code == 403


def test_eeg_visibility_toggle_and_filtering(client: TestClient):
    import asyncio
    pat_headers, patient_id = _create_verified_user(client, "PATIENT", "pat_eeg_vis")
    doc_headers, doctor_id = _create_verified_user(client, "DOCTOR", "dr_eeg_vis")
    _connect_patient_and_doctor(patient_id, doctor_id)

    # Insert a dummy EEG session
    session_id = None
    async def create_dummy_session():
        nonlocal session_id
        async with TestSessionLocal() as session:
            eeg = EegSession(
                user_id=patient_id,
                original_filename="clinical_test.edf",
                stored_path="eeg/clinical_test.edf",
                file_size_bytes=1024,
                file_hash="fakehash123",
                status="COMPLETED",
                uploaded_by_user_id=doctor_id,
                is_shared_with_patient=False,  # Private by default
            )
            session.add(eeg)
            await session.commit()
            await session.refresh(eeg)
            session_id = eeg.id
    asyncio.run(create_dummy_session())

    # Patient lists sessions: private session must NOT appear
    pat_sessions_res = client.get("/api/v1/eeg/sessions", headers=pat_headers)
    assert pat_sessions_res.status_code == 200
    items = pat_sessions_res.json()["items"]
    assert not any(s["id"] == session_id for s in items)

    # An unconnected doctor attempting to toggle visibility MUST be rejected (403 Forbidden)
    unconnected_doc_headers, _ = _create_verified_user(client, "DOCTOR", "dr_unconnected_vis")
    unauth_vis_res = client.patch(
        f"/api/v1/eeg/sessions/{session_id}/visibility",
        headers=unconnected_doc_headers,
        json={"is_shared_with_patient": True},
    )
    assert unauth_vis_res.status_code == 403

    # Connected Doctor toggles visibility to True
    vis_res = client.patch(
        f"/api/v1/eeg/sessions/{session_id}/visibility",
        headers=doc_headers,
        json={"is_shared_with_patient": True},
    )
    assert vis_res.status_code == 200
    assert vis_res.json()["is_shared_with_patient"] is True

    # Patient lists sessions again: session is NOW visible!
    pat_sessions_res2 = client.get("/api/v1/eeg/sessions", headers=pat_headers)
    assert pat_sessions_res2.status_code == 200
    items2 = pat_sessions_res2.json()["items"]
    assert any(s["id"] == session_id for s in items2)
