from fastapi import APIRouter, Depends, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from datetime import datetime, timedelta, timezone
import io

from app.api.deps import DbDep, TargetPatientIdForRead
from app.models.enums import UserRole
from app.models.prediction import Prediction
from app.models.lifestyle import SleepLog, LifestyleLog, TriggerLog
from app.models.user import User
from app.models.patient_profile import PatientProfile
from app.models.medication import Medication, MedicationLog
from app.models.ai_report import AiReport
from app.models.seizure import ManualSeizureLog
from app.schemas.base import StrictModel
from app.models.eeg_session import EegSession
from app.models.recommendation import Recommendation
from app.schemas.recommendation import RecommendationOut
from app.services.pdf_report import generate_clinical_dossier_pdf

router = APIRouter(prefix="/dashboard", tags=["🤒 Patient - Dashboard"])


class DashboardStatsOut(StrictModel):
    # Summary Metrics
    total_seizures_past_30_days: int
    total_seizures_all_time: int
    manual_seizures_all_time: int
    detected_seizures_all_time: int
    days_since_last_seizure: int | None
    
    # Seizure Details
    most_common_seizure_types: list[str]
    recent_auras: list[str]
    
    # Medication Adherence
    medication_adherence_percent: float
    medications_taken: int
    medications_missed: int
    medication_streak: int
    
    # Lifestyle Analytics
    avg_sleep_hours: float
    avg_stress_level: float | None
    most_frequent_triggers: list[str]
    
    recommendations: list[RecommendationOut]


@router.get(
    "",
    response_model=DashboardStatsOut,
    summary="Get Patient Dashboard Analytics",
    description=(
        "Retrieves the aggregated health analytics for the authenticated patient "
        "over the **past 30 days**. This includes robust calculations across manual logs, "
        "EEGs, medications, sleep, stress, and triggers."
    ),
    response_description="A JSON object containing the robust dashboard statistics and recommendations."
)
async def get_dashboard_stats(db: DbDep, target_user_id: TargetPatientIdForRead):
    thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)

    # 1. Seizures Analytics (EEG + Manual)
    eeg_seizures_30d_query = await db.execute(
        select(func.count(Prediction.id))
        .join(EegSession, Prediction.session_id == EegSession.id)
        .where(Prediction.predicted_class == "seizure")
        .where(EegSession.user_id == target_user_id)
        .where(EegSession.created_at >= thirty_days_ago)
    )
    eeg_seizures_30d = eeg_seizures_30d_query.scalar() or 0
    
    manual_seizures_30d_query = await db.execute(
        select(func.count(ManualSeizureLog.id))
        .where(ManualSeizureLog.user_id == target_user_id)
        .where(ManualSeizureLog.occurred_at >= thirty_days_ago)
    )
    manual_seizures_30d = manual_seizures_30d_query.scalar() or 0
    total_seizures_past_30_days = eeg_seizures_30d + manual_seizures_30d

    # All-time Seizures
    eeg_seizures_all_query = await db.execute(
        select(func.count(Prediction.id))
        .join(EegSession, Prediction.session_id == EegSession.id)
        .where(Prediction.predicted_class == "seizure")
        .where(EegSession.user_id == target_user_id)
    )
    eeg_seizures_all = eeg_seizures_all_query.scalar() or 0
    
    manual_seizures_all_query = await db.execute(
        select(func.count(ManualSeizureLog.id))
        .where(ManualSeizureLog.user_id == target_user_id)
    )
    manual_seizures_all = manual_seizures_all_query.scalar() or 0
    total_seizures_all_time = eeg_seizures_all + manual_seizures_all

    # Days since last seizure
    latest_manual = await db.execute(
        select(ManualSeizureLog.occurred_at)
        .where(ManualSeizureLog.user_id == target_user_id)
        .order_by(desc(ManualSeizureLog.occurred_at))
        .limit(1)
    )
    latest_manual_date = latest_manual.scalar()

    latest_eeg = await db.execute(
        select(EegSession.created_at)
        .join(Prediction, Prediction.session_id == EegSession.id)
        .where(Prediction.predicted_class == "seizure")
        .where(EegSession.user_id == target_user_id)
        .order_by(desc(EegSession.created_at))
        .limit(1)
    )
    latest_eeg_date = latest_eeg.scalar()

    def _to_utc(dt: datetime | None) -> datetime | None:
        if dt is None:
            return None
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    dates = [_to_utc(d) for d in (latest_manual_date, latest_eeg_date) if d is not None]
    days_since_last_seizure = None
    if dates:
        most_recent = max(dates)
        days_since_last_seizure = (datetime.now(timezone.utc) - most_recent).days

    # Most common seizure types (Manual)
    types_query = await db.execute(
        select(ManualSeizureLog.seizure_type, func.count(ManualSeizureLog.id).label("cnt"))
        .where(ManualSeizureLog.user_id == target_user_id)
        .where(ManualSeizureLog.occurred_at >= thirty_days_ago)
        .where(ManualSeizureLog.seizure_type != None)
        .group_by(ManualSeizureLog.seizure_type)
        .order_by(desc("cnt"))
        .limit(3)
    )
    most_common_seizure_types = [row[0] for row in types_query.all()]

    # Recent auras (Manual)
    auras_query = await db.execute(
        select(ManualSeizureLog.auras_felt, func.count(ManualSeizureLog.id).label("cnt"))
        .where(ManualSeizureLog.user_id == target_user_id)
        .where(ManualSeizureLog.occurred_at >= thirty_days_ago)
        .where(ManualSeizureLog.auras_felt != None)
        .group_by(ManualSeizureLog.auras_felt)
        .order_by(desc("cnt"))
        .limit(3)
    )
    recent_auras = [row[0] for row in auras_query.all()]

    # 2. Average sleep
    sleep_query = await db.execute(
        select(func.avg(SleepLog.duration_minutes))
        .where(SleepLog.user_id == target_user_id)
        .where(SleepLog.woke_at >= thirty_days_ago)
    )
    avg_sleep_mins = sleep_query.scalar()
    if avg_sleep_mins is None:
        avg_sleep_mins = 0
    avg_sleep_hours = round(float(avg_sleep_mins) / 60.0, 1)

    # 3. Medication adherence (TAKEN vs total logs)
    med_query = await db.execute(
        select(
            func.count(MedicationLog.id).filter(MedicationLog.status == "TAKEN"),
            func.count(MedicationLog.id).filter(MedicationLog.status == "MISSED"),
            func.count(MedicationLog.id)
        )
        .where(MedicationLog.user_id == target_user_id)
        .where(MedicationLog.taken_at >= thirty_days_ago)
    )
    taken, missed, total = med_query.first() or (0, 0, 0)
    adherence = round((taken / total * 100), 1) if total > 0 else 0.0

    # Calculate streak (consecutive days taken without a MISSED log, bounded to 365 days)
    one_year_ago = datetime.now(timezone.utc) - timedelta(days=365)
    logs_query = await db.execute(
        select(func.date(MedicationLog.taken_at).label("d"), MedicationLog.status)
        .where(MedicationLog.user_id == target_user_id)
        .where(MedicationLog.taken_at >= one_year_ago)
        .where(MedicationLog.status.in_(["TAKEN", "MISSED"]))
        .order_by(desc("d"))
        .limit(5000)
    )
    logs = logs_query.all()
    
    streak = 0
    current_date = datetime.now(timezone.utc).date()
    
    # Group by date to see if any MISSED occurred on that date
    daily_status = {}
    for d, status in logs:
        if d not in daily_status:
            daily_status[d] = []
        daily_status[d].append(status)
        
    for i in range(365): # Check up to a year back
        check_date = current_date - timedelta(days=i)
        statuses = daily_status.get(check_date)
        if statuses:
            if "MISSED" in statuses:
                break
            if "TAKEN" in statuses:
                streak += 1
        elif i > 0: # If there's a day with no logs at all, break streak
            break

    # 4. Stress level (from generic LifestyleLog, bounded)
    stress_query = await db.execute(
        select(LifestyleLog.metadata_dict)
        .where(LifestyleLog.user_id == target_user_id)
        .where(LifestyleLog.log_type == "STRESS")
        .where(LifestyleLog.occurred_at >= thirty_days_ago)
        .limit(500)
    )
    stress_logs = stress_query.scalars().all()
    stress_levels = [log.get("severity", 0) for log in stress_logs if isinstance(log, dict) and "severity" in log]
    avg_stress_level = round(sum(stress_levels) / len(stress_levels), 1) if stress_levels else None

    # 5. Most frequent triggers
    triggers_query = await db.execute(
        select(TriggerLog.trigger_name, func.count(TriggerLog.id).label("cnt"))
        .where(TriggerLog.user_id == target_user_id)
        .where(TriggerLog.occurred_at >= thirty_days_ago)
        .group_by(TriggerLog.trigger_name)
        .order_by(desc("cnt"))
        .limit(3)
    )
    most_frequent_triggers = [row[0] for row in triggers_query.all()]

    # 6. Fetch active recommendations from the database (bounded to top 10)
    rec_stmt = (
        select(Recommendation)
        .where(
            Recommendation.user_id == target_user_id,
            Recommendation.is_active == True,
        )
        .order_by(Recommendation.created_at.desc())
        .limit(10)
    )
    recommendations = (await db.execute(rec_stmt)).scalars().all()

    return DashboardStatsOut(
        total_seizures_past_30_days=total_seizures_past_30_days,
        total_seizures_all_time=total_seizures_all_time,
        manual_seizures_all_time=manual_seizures_all,
        detected_seizures_all_time=eeg_seizures_all,
        days_since_last_seizure=days_since_last_seizure,
        most_common_seizure_types=most_common_seizure_types,
        recent_auras=recent_auras,
        medication_adherence_percent=adherence,
        medications_taken=taken,
        medications_missed=missed,
        medication_streak=streak,
        avg_sleep_hours=avg_sleep_hours,
        avg_stress_level=avg_stress_level,
        most_frequent_triggers=most_frequent_triggers,
        recommendations=recommendations,
    )


@router.get(
    "/export-pdf",
    tags=["🤒 Patient - Dashboard"],
    summary="Export Comprehensive Clinical PDF Dossier",
    description="Generates an aesthetic, clinical-grade PDF dossier summarizing patient profile, seizure history, active prescriptions, EEG diagnostics, lifestyle, and AI recommendations.",
)
async def export_dashboard_pdf(db: DbDep, target_user_id: TargetPatientIdForRead):
    # 1. Fetch live aggregated statistics
    stats = await get_dashboard_stats(db, target_user_id)
    
    # 2. Fetch patient user & profile
    patient_user = (await db.execute(select(User).where(User.id == target_user_id))).scalar_one_or_none()
    patient_profile = (await db.execute(select(PatientProfile).where(PatientProfile.user_id == target_user_id))).scalar_one_or_none()
    
    # 3. Fetch active medications
    active_meds = (await db.execute(
        select(Medication)
        .where(Medication.user_id == target_user_id, Medication.is_active == True)
        .order_by(Medication.created_at.desc())
    )).scalars().all()
    
    # 4. Fetch recent detailed manual seizure logs
    recent_seizures = (await db.execute(
        select(ManualSeizureLog)
        .where(ManualSeizureLog.user_id == target_user_id)
        .order_by(ManualSeizureLog.occurred_at.desc())
        .limit(10)
    )).scalars().all()
    
    # 5. Fetch latest EEG session and prediction
    latest_eeg = (await db.execute(
        select(EegSession)
        .where(EegSession.user_id == target_user_id)
        .order_by(EegSession.created_at.desc())
        .limit(1)
    )).scalar_one_or_none()
    
    latest_pred = None
    latest_ai_report = None
    if latest_eeg:
        latest_pred = (await db.execute(
            select(Prediction)
            .where(Prediction.session_id == latest_eeg.id)
            .order_by(Prediction.created_at.desc())
            .limit(1)
        )).scalar_one_or_none()
        
        if latest_pred:
            latest_ai_report = (await db.execute(
                select(AiReport)
                .where(AiReport.prediction_id == latest_pred.id)
                .limit(1)
            )).scalar_one_or_none()

    # 6. Generate comprehensive clinical PDF
    pdf_bytes = generate_clinical_dossier_pdf(
        patient_user=patient_user,
        patient_profile=patient_profile,
        stats=stats,
        active_medications=list(active_meds),
        recent_seizures=list(recent_seizures),
        latest_eeg_session=latest_eeg,
        latest_prediction=latest_pred,
        latest_ai_report=latest_ai_report,
        recommendations=stats.recommendations,
    )
    
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=EpiCare_Clinical_Report_{datetime.now().strftime('%Y%m%d')}.pdf"}
    )
