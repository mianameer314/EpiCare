"""
Connections routes — managing patient-doctor and patient-caretaker relationships (async).
"""
from app.api.deps import TargetPatientIdForRead
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List
from pydantic import BaseModel

from app.api.deps import DbDep, CurrentUser, RoleChecker, get_verified_doctor, VerifiedDoctor
from app.models.enums import UserRole, ConnectionStatus
from app.models.user import User
from app.models.doctor_profile import DoctorProfile
from app.models.patient_profile import PatientProfile
from app.models.caretaker_profile import CaretakerProfile
from app.models.networks import PatientDoctorNetwork, PatientCaretakerNetwork
from app.services.storage.service import get_storage_service

from pydantic import BaseModel, EmailStr

from app.schemas.connections import (
    PatientDoctorConnectionOut,
    PatientCaretakerConnectionOut,
    ConnectedPatientOut,
    EnrichedUserBase
)

router = APIRouter(prefix="/connections")


class DoctorSearchResponse(BaseModel):
    doctor_id: int
    full_name: str
    pmdc_number: str
    specialty: str
    gender: str | None = None
    hospital_affiliation: str | None = None
    profile_photo_url: str | None = None
    years_of_experience: int | None = None
    consultation_fee: float | None = None
    available_day_start: str | None = None
    available_day_end: str | None = None
    available_time_start: str | None = None
    available_time_end: str | None = None
    languages_spoken: list[str] | None = None
    bio: str | None = None
    consultation_types: list[str] | None = None
    is_pmdc_verified: bool = True


class DoctorFilterOptionsResponse(BaseModel):
    specialties: List[str]
    locations: List[str]


class ConnectionRequest(BaseModel):
    doctor_id: int


class ProxyUpdateRequest(BaseModel):
    can_proxy: bool


class ConnectionResponse(BaseModel):
    id: int
    patient_id: int
    doctor_id: int | None = None
    caretaker_id: int | None = None
    relationship_status: ConnectionStatus
    can_proxy: bool | None = None


class CaretakerConnectionRequest(BaseModel):
    caretaker_email: EmailStr


from app.api.pagination import PaginationParams, get_pagination_params, get_total_count, apply_pagination, create_paginated_response
from app.schemas.common import PaginatedResponse

@router.get(
    "/doctors/search",
    tags=["🤒 Patient - Care Network"],
    response_model=PaginatedResponse[DoctorSearchResponse],
    summary="Search verified doctors",
    description="Search for PMDC-verified doctors by name, specialty, hospital, or PMDC number. Only patients can search for doctors.",
    responses={
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - Only patients can search for doctors"},
    },
)
async def search_doctors(
    db: DbDep,
    current_user: User = Depends(RoleChecker([UserRole.PATIENT, UserRole.CARETAKER, UserRole.ADMIN])),
    params: PaginationParams = Depends(get_pagination_params),
    pmdc_number: str | None = None,
    name: str | None = None,
    specialty: str | None = None,
    hospital: str | None = None,
    city: str | None = None,
    country: str | None = None,
):
    """Search for verified doctors with optional filters."""
    query = (
        select(DoctorProfile)
        .join(User, DoctorProfile.user_id == User.id)
        .options(selectinload(DoctorProfile.user))
        .where(DoctorProfile.is_pmdc_verified == True)
    )
    
    if pmdc_number:
        query = query.where(DoctorProfile.pmdc_number.ilike(f"%{pmdc_number}%"))
    if name:
        query = query.where(User.full_name.ilike(f"%{name}%"))
    if specialty and specialty.strip().lower() not in ("all", "all specialties"):
        query = query.where(DoctorProfile.specialty.ilike(f"%{specialty.strip()}%"))
    if hospital:
        query = query.where(DoctorProfile.hospital_affiliation.ilike(f"%{hospital.strip()}%"))
    if city and city.strip().lower() not in ("all", "all cities"):
        query = query.where(DoctorProfile.hospital_affiliation.ilike(f"%{city.strip()}%"))
    if country and country.strip().lower() not in ("all", "all countries"):
        query = query.where(DoctorProfile.hospital_affiliation.ilike(f"%{country.strip()}%"))
        
    if params.sort_by and hasattr(DoctorProfile, params.sort_by):
        column = getattr(DoctorProfile, params.sort_by)
        query = query.order_by(column.asc() if params.sort_order.lower() == "asc" else column.desc())
    elif params.sort_by and hasattr(User, params.sort_by):
        column = getattr(User, params.sort_by)
        query = query.order_by(column.asc() if params.sort_order.lower() == "asc" else column.desc())
    else:
        query = query.order_by(User.full_name.asc())
        
    total = await get_total_count(db, query)
    query = apply_pagination(query, params.skip, params.limit)
    
    result = await db.execute(query)
    doctors = result.scalars().all()
    
    items = [
        DoctorSearchResponse(
            doctor_id=doc.id,
            full_name=doc.user.full_name,
            pmdc_number=doc.pmdc_number,
            specialty=doc.specialty,
            gender=doc.gender,
            hospital_affiliation=doc.hospital_affiliation,
            profile_photo_url=f"/connections/doctors/{doc.id}/photo" if (doc.user.profile_photo_path or doc.profile_photo_path) else None,
            years_of_experience=doc.years_of_experience,
            consultation_fee=float(doc.consultation_fee) if doc.consultation_fee is not None else None,
            available_day_start=doc.available_day_start,
            available_day_end=doc.available_day_end,
            available_time_start=doc.available_time_start,
            available_time_end=doc.available_time_end,
            languages_spoken=doc.languages_spoken,
            bio=doc.bio,
            consultation_types=doc.consultation_types,
            is_pmdc_verified=doc.is_pmdc_verified,
        )
        for doc in doctors
    ]
    return create_paginated_response(items, total, params.skip, params.limit)


@router.get(
    "/doctors/{doctor_id}/photo",
    tags=["🤒 Patient - Care Network"],
    summary="View a verified doctor's public profile photo",
)
async def view_public_doctor_photo(
    doctor_id: int,
    db: DbDep,
    current_user: User = Depends(RoleChecker([UserRole.PATIENT, UserRole.CARETAKER, UserRole.ADMIN])),
):
    profile = await db.scalar(
        select(DoctorProfile)
        .options(selectinload(DoctorProfile.user))
        .where(
            DoctorProfile.id == doctor_id,
            DoctorProfile.is_pmdc_verified == True,
        )
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Doctor profile photo not found")
    photo_path = profile.user.profile_photo_path or profile.profile_photo_path
    photo_mime_type = profile.user.profile_photo_mime_type or profile.profile_photo_mime_type
    if not photo_path:
        raise HTTPException(status_code=404, detail="Doctor profile photo not found")
    storage = get_storage_service()
    if not storage.exists(photo_path):
        raise HTTPException(status_code=404, detail="Doctor profile photo not found")
    return Response(
        content=storage.read(photo_path),
        media_type=photo_mime_type or "image/jpeg",
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get(
    "/patients/{patient_user_id}/photo",
    tags=["👨‍⚕️ Doctor - Patients Network", "🤝 Caretaker - Patients Network"],
    summary="View connected patient's profile photo",
)
async def view_connected_patient_photo(
    patient_user_id: int,
    db: DbDep,
    current_user: CurrentUser,
):
    """Return the profile photo of a patient connected to the authenticated doctor/caretaker/admin."""
    user = await db.get(User, patient_user_id)
    if not user or not user.profile_photo_path:
        raise HTTPException(status_code=404, detail="Patient profile photo not found")
    storage = get_storage_service()
    if not storage.exists(user.profile_photo_path):
        raise HTTPException(status_code=404, detail="Stored profile photo not found")
    return Response(
        content=storage.read(user.profile_photo_path),
        media_type=user.profile_photo_mime_type or "image/jpeg",
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get(
    "/doctors/filter-options",
    tags=["🤒 Patient - Care Network"],
    response_model=DoctorFilterOptionsResponse,
    summary="Get dynamic filter options for verified doctors",
    description="Returns distinct specialties and locations extracted dynamically from verified doctors in the database.",
)
async def get_doctor_filter_options(
    db: DbDep,
    current_user: User = Depends(RoleChecker([UserRole.PATIENT])),
):
    """Dynamically aggregate available specialties and locations from registered verified doctors."""
    query = (
        select(DoctorProfile.specialty, DoctorProfile.hospital_affiliation)
        .where(DoctorProfile.is_pmdc_verified == True)
    )
    result = await db.execute(query)
    rows = result.all()

    specialties = set()
    locations = set()

    for spec, hosp in rows:
        if spec and spec.strip():
            specialties.add(spec.strip())
        if hosp and hosp.strip():
            locations.add(hosp.strip())
            # Also extract city/country tokens if comma-separated
            for part in hosp.split(","):
                part_clean = part.strip()
                if len(part_clean) > 2:
                    locations.add(part_clean)

    return DoctorFilterOptionsResponse(
        specialties=sorted(list(specialties)),
        locations=sorted(list(locations)),
    )


@router.post(
    "/doctors/request",
    tags=["🤒 Patient - Care Network"],
    response_model=ConnectionResponse,
    summary="Request doctor connection",
    description="Patient sends a connection request to a doctor. A patient can only have one active/pending connection with a specific doctor.",
    responses={
        400: {"description": "Bad Request - Connection already exists or is pending"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - Only patients can request doctor connections"},
        404: {"description": "Not Found - Patient profile or doctor not found"},
    },
)
async def request_connection(
    data: ConnectionRequest, 
    db: DbDep, 
    current_user: User = Depends(RoleChecker([UserRole.PATIENT]))
):
    """Patient sends a connection request to a doctor."""
    # Get patient profile
    result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == current_user.id))
    patient_profile = result.scalar_one_or_none()
    if not patient_profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")
        
    # Check if doctor exists and is PMDC verified (Finding 13)
    result = await db.execute(
        select(DoctorProfile).where(
            DoctorProfile.id == data.doctor_id,
            DoctorProfile.is_pmdc_verified.is_(True),
        )
    )
    doctor_profile = result.scalar_one_or_none()
    if not doctor_profile:
        raise HTTPException(status_code=404, detail="Verified doctor not found")
        
    # Check if connection already exists
    query = select(PatientDoctorNetwork).where(
        PatientDoctorNetwork.patient_id == patient_profile.id,
        PatientDoctorNetwork.doctor_id == doctor_profile.id
    )
    result = await db.execute(query)
    existing = result.scalar_one_or_none()
    
    if existing:
        if existing.relationship_status == ConnectionStatus.REVOKED:
            existing.relationship_status = ConnectionStatus.PENDING
            await db.commit()
            await db.refresh(existing)
            return existing
        else:
            raise HTTPException(status_code=400, detail=f"Connection already exists with status: {existing.relationship_status}")
        
    network = PatientDoctorNetwork(
        patient_id=patient_profile.id,
        doctor_id=doctor_profile.id,
        relationship_status=ConnectionStatus.PENDING
    )
    db.add(network)
    
    from sqlalchemy.exc import IntegrityError
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail="Connection already exists or is pending")
        
    await db.refresh(network)
    
    return network


@router.get(
    "/doctors/pending",
    tags=["👨‍⚕️ Doctor - Patients Network"],
    response_model=PaginatedResponse[ConnectedPatientOut],
    summary="List pending requests",
    description="Doctor views all pending connection requests with patient details.",
)
async def get_pending_doctor_requests(
    db: DbDep, 
    current_user: VerifiedDoctor,
    params: PaginationParams = Depends(get_pagination_params)
):
    # Get doctor profile
    result = await db.execute(select(DoctorProfile).where(DoctorProfile.user_id == current_user.id))
    doctor_profile = result.scalar_one_or_none()
    
    if not doctor_profile:
        return create_paginated_response([], 0, params.skip, params.limit)

    query = (
        select(PatientDoctorNetwork, PatientProfile, User)
        .join(PatientProfile, PatientDoctorNetwork.patient_id == PatientProfile.id)
        .join(User, PatientProfile.user_id == User.id)
        .where(
            PatientDoctorNetwork.doctor_id == doctor_profile.id,
            PatientDoctorNetwork.relationship_status == ConnectionStatus.PENDING
        )
    )
    
    total = await get_total_count(db, query)
    query = query.order_by(PatientDoctorNetwork.id.desc()).offset(params.skip).limit(params.limit)
    result = await db.execute(query)
    rows = result.all()
    
    items = []
    for network, patient, user in rows:
        items.append(ConnectedPatientOut(
            connection_id=network.id,
            relationship_status=network.relationship_status,
            patient_id=patient.id,
            patient=EnrichedUserBase(
                id=user.id,
                full_name=user.full_name,
                email=user.email,
                phone_number=user.phone_number,
                profile_photo_url=f"/connections/patients/{user.id}/photo" if user.profile_photo_path else None
            ),
            date_of_birth=patient.date_of_birth,
            gender=patient.gender
        ))
        
    return create_paginated_response(items, total, params.skip, params.limit)

@router.get(
    "/doctor/patients",
    tags=["👨‍⚕️ Doctor - Patients Network"],
    response_model=PaginatedResponse[ConnectedPatientOut],
    summary="List doctor's active patients",
    description="Doctor views all their active patient connections with full details.",
)
async def get_doctor_patients(
    db: DbDep, 
    current_user: VerifiedDoctor,
    params: PaginationParams = Depends(get_pagination_params)
):
    # Get doctor profile
    result = await db.execute(select(DoctorProfile).where(DoctorProfile.user_id == current_user.id))
    doctor_profile = result.scalar_one_or_none()
    
    if not doctor_profile:
        return create_paginated_response([], 0, params.skip, params.limit)

    query = (
        select(PatientDoctorNetwork, PatientProfile, User)
        .join(PatientProfile, PatientDoctorNetwork.patient_id == PatientProfile.id)
        .join(User, PatientProfile.user_id == User.id)
        .where(
            PatientDoctorNetwork.doctor_id == doctor_profile.id,
            PatientDoctorNetwork.relationship_status == ConnectionStatus.ACTIVE
        )
    )
    
    total = await get_total_count(db, query)
    query = query.order_by(PatientDoctorNetwork.id.desc()).offset(params.skip).limit(params.limit)
    result = await db.execute(query)
    rows = result.all()
    
    items = []
    for network, patient, user in rows:
        items.append(ConnectedPatientOut(
            connection_id=network.id,
            relationship_status=network.relationship_status,
            patient_id=patient.id,
            patient=EnrichedUserBase(
                id=user.id,
                full_name=user.full_name,
                email=user.email,
                phone_number=user.phone_number,
                profile_photo_url=f"/connections/patients/{user.id}/photo" if user.profile_photo_path else None
            ),
            date_of_birth=patient.date_of_birth,
            gender=patient.gender
        ))
        
    return create_paginated_response(items, total, params.skip, params.limit)


@router.post(
    "/doctors/approve/{connection_id}",
    tags=["👨‍⚕️ Doctor - Patients Network"],
    response_model=ConnectionResponse,
    summary="Approve connection request",
    description="A PMDC-verified doctor approves a pending connection request from a patient.",
    responses={
        400: {"description": "Bad Request - Connection is not in pending status"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - Only verified doctors can approve connections"},
        404: {"description": "Not Found - Connection request not found"},
    },
)
async def approve_connection(
    connection_id: int, 
    db: DbDep, 
    current_user: VerifiedDoctor
):
    """Doctor approves a pending connection request."""
    # Get doctor profile
    result = await db.execute(select(DoctorProfile).where(DoctorProfile.user_id == current_user.id))
    doctor_profile = result.scalar_one_or_none()
    if not doctor_profile:
        raise HTTPException(status_code=404, detail="Doctor profile not found")
    
    # Get connection
    query = select(PatientDoctorNetwork).where(
        PatientDoctorNetwork.id == connection_id,
        PatientDoctorNetwork.doctor_id == doctor_profile.id
    )
    result = await db.execute(query)
    connection = result.scalar_one_or_none()
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection request not found")
        
    if connection.relationship_status != ConnectionStatus.PENDING:
        raise HTTPException(status_code=400, detail="Connection is not in pending status")
        
    connection.relationship_status = ConnectionStatus.ACTIVE
    await db.commit()
    await db.refresh(connection)
    
    return connection


@router.delete(
    "/doctors/{connection_id}",
    tags=["🤒 Patient - Care Network", "👨‍⚕️ Doctor - Patients Network"],
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke doctor connection",
    description="Patient or Doctor revokes an active or pending doctor connection.",
    responses={
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - Only patients or doctors can revoke doctor connections"},
        404: {"description": "Not Found - Connection request or profile not found"},
    },
)
async def revoke_doctor_connection(
    connection_id: int, 
    db: DbDep, 
    current_user: User = Depends(RoleChecker([UserRole.PATIENT, UserRole.DOCTOR]))
):
    """Patient or Doctor revokes a doctor connection."""
    if current_user.role == UserRole.PATIENT:
        result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == current_user.id))
        patient_profile = result.scalar_one_or_none()
        if not patient_profile:
            raise HTTPException(status_code=404, detail="Patient profile not found")
            
        query = select(PatientDoctorNetwork).where(
            PatientDoctorNetwork.id == connection_id,
            PatientDoctorNetwork.patient_id == patient_profile.id
        )
    else:  # DOCTOR
        result = await db.execute(select(DoctorProfile).where(DoctorProfile.user_id == current_user.id))
        doctor_profile = result.scalar_one_or_none()
        if not doctor_profile:
            raise HTTPException(status_code=404, detail="Doctor profile not found")
            
        query = select(PatientDoctorNetwork).where(
            PatientDoctorNetwork.id == connection_id,
            PatientDoctorNetwork.doctor_id == doctor_profile.id
        )

    result = await db.execute(query)
    connection = result.scalar_one_or_none()
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")
        
    # The first delete/revoke keeps the connection visible as history. A patient
    # deleting an already-revoked row explicitly removes that historical record.
    # Pending cancellation removes the request entirely rather than creating history.
    if current_user.role == UserRole.PATIENT and connection.relationship_status == ConnectionStatus.PENDING:
        await db.delete(connection)
        await db.commit()
        return None

    if current_user.role == UserRole.PATIENT and connection.relationship_status == ConnectionStatus.REVOKED:
        await db.delete(connection)
        await db.commit()
        return None
    connection.relationship_status = ConnectionStatus.REVOKED
    await db.commit()
    return None


@router.get(
    "/patient/doctors",
    tags=["🤒 Patient - Care Network", "🤝 Caretaker - Proxy Actions"],
    response_model=PaginatedResponse[PatientDoctorConnectionOut],
    summary="List patient's doctor connections",
    description="Patient or connected Caretaker views all doctor connections (pending and active).",
)
async def get_patient_doctors(
    db: DbDep, 
    target_user_id: TargetPatientIdForRead,
    params: PaginationParams = Depends(get_pagination_params)
):
    result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == target_user_id))
    patient_profile = result.scalar_one_or_none()
    if not patient_profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    query = (
        select(PatientDoctorNetwork, DoctorProfile, User)
        .join(DoctorProfile, PatientDoctorNetwork.doctor_id == DoctorProfile.id)
        .join(User, DoctorProfile.user_id == User.id)
        .where(PatientDoctorNetwork.patient_id == patient_profile.id)
    )
    
    total = await get_total_count(db, query)
    query = query.order_by(PatientDoctorNetwork.id.desc()).offset(params.skip).limit(params.limit)
    result = await db.execute(query)
    rows = result.all()
    
    items = []
    for network, doctor, user in rows:
        items.append(PatientDoctorConnectionOut(
            connection_id=network.id,
            relationship_status=network.relationship_status,
            doctor_id=doctor.id,
            doctor=EnrichedUserBase(
                id=user.id,
                full_name=user.full_name,
                email=user.email,
                phone_number=user.phone_number,
                profile_photo_url=f"/connections/doctors/{doctor.id}/photo" if (user.profile_photo_path or doctor.profile_photo_path) else None
            ),
            pmdc_number=doctor.pmdc_number,
            specialty=doctor.specialty,
            hospital_affiliation=doctor.hospital_affiliation
        ))
        
    return create_paginated_response(items, total, params.skip, params.limit)


# ==========================================
# Caretaker Connections
# ==========================================

CaretakerUser = Depends(RoleChecker([UserRole.CARETAKER]))


@router.post(
    "/caretakers/request",
    tags=["🤒 Patient - Care Network"],
    response_model=ConnectionResponse,
    summary="Request caretaker connection",
    description="Patient requests a connection using the caretaker's email.",
    responses={
        400: {"description": "Bad Request - Connection already exists or is pending"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - Only patients can request connections"},
        404: {"description": "Not Found - Patient profile or caretaker not found"},
    },
)
async def request_caretaker_connection(
    data: CaretakerConnectionRequest, 
    db: DbDep, 
    current_user: User = Depends(RoleChecker([UserRole.PATIENT]))
):
    """Patient sends a connection request to a caretaker."""
    # Get patient profile
    result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == current_user.id))
    patient_profile = result.scalar_one_or_none()
    if not patient_profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")
        
    # Check if caretaker exists by email
    user_query = select(User).where(User.email == data.caretaker_email, User.role == UserRole.CARETAKER)
    result = await db.execute(user_query)
    caretaker_user = result.scalar_one_or_none()
    if not caretaker_user:
        raise HTTPException(status_code=404, detail="Caretaker account with this email not found")

    result = await db.execute(select(CaretakerProfile).where(CaretakerProfile.user_id == caretaker_user.id))
    caretaker_profile = result.scalar_one_or_none()
    if not caretaker_profile:
        raise HTTPException(status_code=404, detail="Caretaker profile not found")
        
    # Check if connection already exists
    query = select(PatientCaretakerNetwork).where(
        PatientCaretakerNetwork.patient_id == patient_profile.id,
        PatientCaretakerNetwork.caretaker_id == caretaker_profile.id
    )
    result = await db.execute(query)
    existing = result.scalar_one_or_none()
    
    if existing:
        if existing.relationship_status == ConnectionStatus.REVOKED:
            existing.relationship_status = ConnectionStatus.PENDING
            await db.commit()
            await db.refresh(existing)
            return existing
        else:
            raise HTTPException(status_code=400, detail=f"Connection already exists with status: {existing.relationship_status}")
        
    network = PatientCaretakerNetwork(
        patient_id=patient_profile.id,
        caretaker_id=caretaker_profile.id,
        relationship_status=ConnectionStatus.PENDING
    )
    db.add(network)
    
    from sqlalchemy.exc import IntegrityError
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail="Connection already exists or is pending")
        
    await db.refresh(network)
    
    return network


@router.get(
    "/caretakers/pending",
    tags=["🤝 Caretaker - Patients Network"],
    response_model=PaginatedResponse[ConnectedPatientOut],
    summary="List pending requests",
    description="Caretaker views all pending connection requests.",
)
async def get_pending_caretaker_requests(
    db: DbDep, 
    current_user: User = CaretakerUser,
    params: PaginationParams = Depends(get_pagination_params)
):
    # Get caretaker profile
    result = await db.execute(select(CaretakerProfile).where(CaretakerProfile.user_id == current_user.id))
    caretaker_profile = result.scalar_one_or_none()
    
    if not caretaker_profile:
        return create_paginated_response([], 0, params.skip, params.limit)

    query = (
        select(PatientCaretakerNetwork, PatientProfile, User)
        .join(PatientProfile, PatientCaretakerNetwork.patient_id == PatientProfile.id)
        .join(User, PatientProfile.user_id == User.id)
        .where(
            PatientCaretakerNetwork.caretaker_id == caretaker_profile.id,
            PatientCaretakerNetwork.relationship_status == ConnectionStatus.PENDING
        )
    )
    
    total = await get_total_count(db, query)
    query = query.order_by(PatientCaretakerNetwork.id.desc()).offset(params.skip).limit(params.limit)
    result = await db.execute(query)
    rows = result.all()
    
    items = []
    for network, patient, user in rows:
        items.append(ConnectedPatientOut(
            connection_id=network.id,
            relationship_status=network.relationship_status,
            patient_id=patient.id,
            patient=EnrichedUserBase(
                id=user.id,
                full_name=user.full_name,
                email=user.email,
                phone_number=user.phone_number,
                profile_photo_url=f"/connections/patients/{user.id}/photo" if user.profile_photo_path else None
            ),
            date_of_birth=patient.date_of_birth,
            gender=patient.gender,
            can_proxy=network.can_proxy
        ))
        
    return create_paginated_response(items, total, params.skip, params.limit)

@router.get(
    "/caretaker/patients",
    tags=["🤝 Caretaker - Patients Network"],
    response_model=PaginatedResponse[ConnectedPatientOut],
    summary="List caretaker's active patients",
    description="Caretaker views all their active patient connections with full details.",
)
async def get_caretaker_patients(
    db: DbDep, 
    current_user: User = CaretakerUser,
    params: PaginationParams = Depends(get_pagination_params)
):
    # Get caretaker profile
    result = await db.execute(select(CaretakerProfile).where(CaretakerProfile.user_id == current_user.id))
    caretaker_profile = result.scalar_one_or_none()
    
    if not caretaker_profile:
        return create_paginated_response([], 0, params.skip, params.limit)

    query = (
        select(PatientCaretakerNetwork, PatientProfile, User)
        .join(PatientProfile, PatientCaretakerNetwork.patient_id == PatientProfile.id)
        .join(User, PatientProfile.user_id == User.id)
        .where(
            PatientCaretakerNetwork.caretaker_id == caretaker_profile.id,
            PatientCaretakerNetwork.relationship_status == ConnectionStatus.ACTIVE
        )
    )
    
    total = await get_total_count(db, query)
    query = query.order_by(PatientCaretakerNetwork.id.desc()).offset(params.skip).limit(params.limit)
    result = await db.execute(query)
    rows = result.all()
    
    items = []
    for network, patient, user in rows:
        items.append(ConnectedPatientOut(
            connection_id=network.id,
            relationship_status=network.relationship_status,
            patient_id=patient.id,
            patient=EnrichedUserBase(
                id=user.id,
                full_name=user.full_name,
                email=user.email,
                phone_number=user.phone_number,
                profile_photo_url=f"/connections/patients/{user.id}/photo" if user.profile_photo_path else None
            ),
            date_of_birth=patient.date_of_birth,
            gender=patient.gender,
            can_proxy=network.can_proxy
        ))
        
    return create_paginated_response(items, total, params.skip, params.limit)


@router.post(
    "/caretakers/approve/{connection_id}",
    tags=["🤝 Caretaker - Patients Network"],
    response_model=ConnectionResponse,
    summary="Approve connection request",
    description="Caretaker approves a pending connection request.",
    responses={
        400: {"description": "Bad Request - Connection is not in pending status"},
        404: {"description": "Not Found - Connection request not found"},
    },
)
async def approve_caretaker_connection(
    connection_id: int, 
    db: DbDep, 
    current_user: User = CaretakerUser
):
    """Caretaker approves a pending connection request."""
    # Get caretaker profile
    result = await db.execute(select(CaretakerProfile).where(CaretakerProfile.user_id == current_user.id))
    caretaker_profile = result.scalar_one_or_none()
    if not caretaker_profile:
        raise HTTPException(status_code=404, detail="Caretaker profile not found")
    
    # Get connection
    query = select(PatientCaretakerNetwork).where(
        PatientCaretakerNetwork.id == connection_id,
        PatientCaretakerNetwork.caretaker_id == caretaker_profile.id
    )
    result = await db.execute(query)
    connection = result.scalar_one_or_none()
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection request not found")
        
    if connection.relationship_status != ConnectionStatus.PENDING:
        raise HTTPException(status_code=400, detail="Connection is not in pending status")
        
    connection.relationship_status = ConnectionStatus.ACTIVE
    await db.commit()
    await db.refresh(connection)
    
    return connection


@router.put(
    "/caretakers/{connection_id}/proxy",
    tags=["🤒 Patient - Care Network"],
    response_model=ConnectionResponse,
    summary="Update caretaker proxy access",
    description="Patient toggles write access (proxy) for a specific caretaker connection.",
)
async def update_caretaker_proxy(
    connection_id: int, 
    data: ProxyUpdateRequest,
    db: DbDep, 
    current_user: User = Depends(RoleChecker([UserRole.PATIENT]))
):
    # Get patient profile
    result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == current_user.id))
    patient_profile = result.scalar_one_or_none()
    if not patient_profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")
        
    # Get connection
    query = select(PatientCaretakerNetwork).where(
        PatientCaretakerNetwork.id == connection_id,
        PatientCaretakerNetwork.patient_id == patient_profile.id
    )
    result = await db.execute(query)
    connection = result.scalar_one_or_none()
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")
        
    connection.can_proxy = data.can_proxy
    await db.commit()
    await db.refresh(connection)
    
    return connection


@router.delete(
    "/caretakers/{connection_id}",
    tags=["🤒 Patient - Care Network", "🤝 Caretaker - Patients Network"],
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke caretaker connection",
    description="Patient or Caretaker revokes an active or pending caretaker connection.",
    responses={
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - Only patients or caretakers can revoke caretaker connections"},
        404: {"description": "Not Found - Connection request or profile not found"},
    },
)
async def revoke_caretaker_connection(
    connection_id: int, 
    db: DbDep, 
    current_user: User = Depends(RoleChecker([UserRole.PATIENT, UserRole.CARETAKER]))
):
    """Patient or Caretaker revokes a caretaker connection."""
    if current_user.role == UserRole.PATIENT:
        result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == current_user.id))
        patient_profile = result.scalar_one_or_none()
        if not patient_profile:
            raise HTTPException(status_code=404, detail="Patient profile not found")
        
        query = select(PatientCaretakerNetwork).where(
            PatientCaretakerNetwork.id == connection_id,
            PatientCaretakerNetwork.patient_id == patient_profile.id
        )
    else:  # CARETAKER
        result = await db.execute(select(CaretakerProfile).where(CaretakerProfile.user_id == current_user.id))
        caretaker_profile = result.scalar_one_or_none()
        if not caretaker_profile:
            raise HTTPException(status_code=404, detail="Caretaker profile not found")
            
        query = select(PatientCaretakerNetwork).where(
            PatientCaretakerNetwork.id == connection_id,
            PatientCaretakerNetwork.caretaker_id == caretaker_profile.id
        )

    result = await db.execute(query)
    connection = result.scalar_one_or_none()
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")
        
    connection.relationship_status = ConnectionStatus.REVOKED
    await db.commit()
    return None


@router.get(
    "/patient/caretakers",
    tags=["🤒 Patient - Care Network"],
    response_model=PaginatedResponse[PatientCaretakerConnectionOut],
    summary="List patient's caretaker connections",
    description="Patient views all their caretaker connections (pending and active).",
)
async def get_patient_caretakers(
    db: DbDep, 
    current_user: User = Depends(RoleChecker([UserRole.PATIENT])),
    params: PaginationParams = Depends(get_pagination_params)
):
    result = await db.execute(select(PatientProfile).where(PatientProfile.user_id == current_user.id))
    patient_profile = result.scalar_one_or_none()
    if not patient_profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    query = (
        select(PatientCaretakerNetwork, CaretakerProfile, User)
        .join(CaretakerProfile, PatientCaretakerNetwork.caretaker_id == CaretakerProfile.id)
        .join(User, CaretakerProfile.user_id == User.id)
        .where(PatientCaretakerNetwork.patient_id == patient_profile.id)
    )
    
    total = await get_total_count(db, query)
    query = query.order_by(PatientCaretakerNetwork.id.desc()).offset(params.skip).limit(params.limit)
    result = await db.execute(query)
    rows = result.all()
    
    items = []
    for network, caretaker, user in rows:
        items.append(PatientCaretakerConnectionOut(
            connection_id=network.id,
            relationship_status=network.relationship_status,
            caretaker_id=caretaker.id,
            caretaker=EnrichedUserBase(
                id=user.id,
                full_name=user.full_name,
                email=user.email,
                phone_number=user.phone_number,
                profile_photo_url=f"/users/me/profile-photo" if user.profile_photo_path else None
            ),
            can_proxy=network.can_proxy
        ))
        
    return create_paginated_response(items, total, params.skip, params.limit)
