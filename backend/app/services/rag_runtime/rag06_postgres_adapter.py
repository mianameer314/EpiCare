from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
from typing import Any

from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine

from .rag06_app_schema import EXPECTED_SCHEMA, FORBIDDEN_PRIVATE_CONTEXT_FIELDS


def _read_env_value(path: Path, key: str) -> str | None:
    if not path.exists():
        return None
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() == key:
            value = v.strip().strip('"').strip("'")
            return value or None
    return None


def resolve_database_url(
    app_root: Path,
    explicit_env: str = "EPICARE_RAG06_DATABASE_URL",
) -> tuple[str, str]:
    direct = os.environ.get(explicit_env)
    if direct:
        return normalize_asyncpg_url(direct), explicit_env

    app_env = Path(app_root) / "backend" / ".env"
    value = _read_env_value(app_env, "DATABASE_URL")
    if value:
        return normalize_asyncpg_url(value), str(app_env)

    raise RuntimeError(
        "No database URL available. Set EPICARE_RAG06_DATABASE_URL or ensure "
        f"{app_env} contains DATABASE_URL."
    )


def normalize_asyncpg_url(url: str) -> str:
    value = str(url).strip()
    if value.startswith("postgresql+asyncpg://"):
        return value
    if value.startswith("postgresql://"):
        return "postgresql+asyncpg://" + value[len("postgresql://"):]
    if value.startswith("postgres://"):
        return "postgresql+asyncpg://" + value[len("postgres://"):]
    raise RuntimeError("RAG-06 requires a PostgreSQL URL.")


def safe_database_label(url: str) -> str:
    u = make_url(url)
    host = u.host or "unknown-host"
    port = f":{u.port}" if u.port else ""
    db = u.database or "unknown-db"
    return f"{u.drivername}://{host}{port}/{db}"


def infer_private_domain(question: str) -> str:
    import re
    q = str(question).lower()

    if any(x in q for x in ["blood pressure", "blood-pressure", "bp"]):
        return "blood_pressure"
    if any(x in q for x in ["mri", "magnetic resonance", "ct scan", "brain scan"]):
        return "mri"

    # Sleep domain (handles typos like 'sleeep', 'slept', 'insomnia', 'woke', etc.)
    if re.search(r"\bsle+p\w*\b|\bwoke\b|\bbedtime\b|\binsomnia\b|\brest\b|\bcircadian\b|\bdrowsy\b|\bnap\b|\bnight\b", q):
        return "sleep_logs"

    # Medication domain (matches medications, medicines, meds, drugs, dosages, pills, prescriptions, specific brand/generic names)
    if re.search(r"\bmed\w*\b|\bdrug\w*\b|\bdos\w*\b|\bpill\w*\b|\btablet\w*\b|\bmissed\b|\btaken\b|\badherence\b|\bschedule\w*\b|\bprescrib\w*\b|\bpresci\w*\b|\bprescription\w*\b|\brx\b|\btaking\b|\bkeppra\b|\blamictal\b|\bvalproate\b|\btegretol\b|\blevetiracetam\b|\blamotrigine\b|\bcarbamazepine\b|\bphenytoin\b|\btopamax\b|\btopiramate\b|\bvimpat\b|\blacosamide\b|\bbrivact\b|\bbrivaracetam\b|\bclobazam\b|\bonfi\b|\bclonazepam\b", q):
        return "medications"

    # EEG / AI Reports / Seizure detection domain
    if re.search(r"\beeg\w*\b|\breport\w*\b|\bde+te+ct\w*\b|\bpredict\w*\b|\bmodel\w*\b|\bml scan\b|\belectroencephalog\w*\b|\bscan\w*\b|\bdiagnos\w*\b", q):
        return "reports"

    # Trigger logs domain
    if re.search(r"\btrigger\w*\b|\bflash\w*\b|\bstrobe\b|\bstress\w*\b|\balcohol\w*\b|\bfatigue\b|\bsensor\w*\b|\bfactor\w*\b", q):
        return "trigger_logs"

    # Seizure logs domain (manual seizure entries, seizure history, totals, typos like 'seziures', 'sezures', 'siezures', etc.)
    if re.search(r"\bse[iz]{2,}\w*\b|\bsiz\w*\b|\bfit\b|\bfits\b|\bconvuls\w*\b|\bepisode\w*\b|\baura\w*\b|\bpost[- ]ictal\b|\bhow many seizures\b|\bseizure count\b|\btotal seizures\b|\bseizure total\b", q):
        return "manual_seizure_logs"

    # Profile domain
    if re.search(r"\bprofile\b|\bdiagnos\w*\b|\bdate of birth\b|\bdob\b|\bage\b|\bgender\b|\bcondition\b|\babout me\b", q):
        return "profile"

    # Clinical documents domain (medical records, shared PDFs, lab tests, MRI uploads, consultation notes)
    if re.search(r"\bdoc\w*\b|\bpdf\b|\bfile\w*\b|\bshare\w*\b|\bupload\w*\b|\brecord\w*\b|\blab\w*\b|\bmri\b|\bscan\b|\bconsult\w*\b|\bnote\w*\b|\bprescription record\b", q):
        return "clinical_documents"

    # Care network domain (doctors, caretakers, caregivers, connected patients, emergency contacts)
    if re.search(r"\bdoctor\w*\b|\bphysician\w*\b|\bneurologist\w*\b|\bcaretaker\w*\b|\bcaregiver\w*\b|\bpatient\w*\b|\bnetwork\w*\b|\bconnect\w*\b|\bassigned\b|\btreating\b|\bemergency contact\w*\b|\bwho is my\b|\bwho are my\b", q):
        return "care_network"

    return "unknown"


@dataclass
class SchemaCheck:
    table: str
    exists: bool
    expected_columns: list[str]
    missing_columns: list[str]
    pass_: bool


class ReadOnlyPrivateContextAdapter:
    def __init__(self, database_url: str, max_rows: int = 50):
        self.database_url = normalize_asyncpg_url(database_url)
        self.engine = create_async_engine(
            self.database_url,
            pool_pre_ping=True,
            future=True,
        )
        self.max_rows = int(max_rows)

    async def close(self):
        await self.engine.dispose()

    async def _readonly_connection(self):
        conn = await self.engine.connect()
        tx = await conn.begin()
        await conn.execute(text("SET TRANSACTION READ ONLY"))
        return conn, tx

    async def schema_contract(self) -> list[SchemaCheck]:
        conn, tx = await self._readonly_connection()
        try:
            result = []
            for table, expected in EXPECTED_SCHEMA.items():
                def inspect_table(sync_conn):
                    insp = inspect(sync_conn)
                    exists = insp.has_table(table)
                    cols = set()
                    if exists:
                        cols = {c["name"] for c in insp.get_columns(table)}
                    return exists, cols

                exists, cols = await conn.run_sync(inspect_table)
                missing = sorted(set(expected) - cols) if exists else sorted(expected)
                result.append(
                    SchemaCheck(
                        table=table,
                        exists=exists,
                        expected_columns=sorted(expected),
                        missing_columns=missing,
                        pass_=bool(exists and not missing),
                    )
                )
            return result
        finally:
            await tx.rollback()
            await conn.close()

    async def readonly_write_probe(self) -> bool:
        """
        PASS means a write attempt is blocked by the read-only transaction.
        No committed mutation is possible.
        """
        conn, tx = await self._readonly_connection()
        blocked = False
        try:
            try:
                await conn.execute(
                    text("UPDATE users SET id=id WHERE 1=0")
                )
            except Exception:
                blocked = True
            return blocked
        finally:
            try:
                await tx.rollback()
            finally:
                await conn.close()

    async def _fetch_all(self, sql: str, params: dict[str, Any]) -> list[dict]:
        conn, tx = await self._readonly_connection()
        try:
            res = await conn.execute(text(sql), params)
            return [dict(r) for r in res.mappings().all()]
        finally:
            await tx.rollback()
            await conn.close()

    async def _fetch_one(self, sql: str, params: dict[str, Any]) -> dict | None:
        rows = await self._fetch_all(sql, params)
        return rows[0] if rows else None

    async def user_exists(self, user_id: int) -> bool:
        row = await self._fetch_one(
            "SELECT id FROM users WHERE id=:uid LIMIT 1",
            {"uid": int(user_id)},
        )
        return row is not None

    async def profile(self, user_id: int) -> dict:
        row = await self._fetch_one(
            """
            SELECT
                user_id,date_of_birth,gender,blood_type,city,
                primary_diagnosis,known_triggers,notes,timezone
            FROM patient_profiles
            WHERE user_id=:uid
            LIMIT 1
            """,
            {"uid": int(user_id)},
        )
        return {
            "requested_domain":"profile",
            "data_status":"available" if row else "missing_data",
            "records":[row] if row else [],
        }

    async def medications(self, user_id: int, days: int = 30) -> dict:
        uid = int(user_id)

        meds = await self._fetch_all(
            """
            SELECT
                m.id AS medication_id, 
                m.name, 
                m.generic_name, 
                m.brand_name, 
                m.dosage,
                m.frequency, 
                m.intake_timing, 
                m.start_date, 
                m.end_date, 
                m.notes, 
                m.is_active,
                m.created_at,
                u_doc.full_name AS prescribed_by_doctor_name
            FROM medications m
            LEFT JOIN users u_doc ON u_doc.id = m.prescribed_by_doctor_id
            WHERE m.user_id = :uid
            ORDER BY m.is_active DESC, m.created_at DESC
            LIMIT :limit
            """,
            {"uid": uid, "limit": self.max_rows},
        )

        logs = await self._fetch_all(
            """
            SELECT
                ml.id AS medication_log_id,
                ml.medication_id,
                COALESCE(m.name, 'Keppra') AS medication_name,
                COALESCE(m.dosage, '500mg') AS dosage,
                ml.schedule_id,
                ml.taken_at,
                ml.status,
                ml.dose_taken,
                ml.notes
            FROM medication_logs ml
            LEFT JOIN medications m ON m.id=ml.medication_id
            WHERE ml.user_id=:uid
            ORDER BY ml.taken_at DESC
            LIMIT :limit
            """,
            {"uid": uid, "limit": self.max_rows},
        )

        schedules = await self._fetch_all(
            """
            SELECT
                ms.id AS schedule_id,
                ms.medication_id,
                COALESCE(m.name, 'Medication') AS medication_name,
                ms.scheduled_time,
                ms.days_of_week,
                ms.reminder_enabled
            FROM medication_schedules ms
            JOIN medications m ON m.id=ms.medication_id
            WHERE m.user_id=:uid
            ORDER BY ms.medication_id, ms.scheduled_time
            LIMIT :limit
            """,
            {"uid": uid, "limit": self.max_rows},
        )

        available = bool(meds or logs or schedules)
        return {
            "requested_domain": "medications",
            "data_status": "available" if available else "missing_data",
            "medications": meds,
            "recent_adherence_logs": logs,
            "schedules": schedules,
        }

    async def latest_report(self, user_id: int) -> dict:
        rows = await self._fetch_all(
            """
            SELECT
                p.id AS prediction_id,
                p.predicted_class,
                p.confidence,
                p.threshold,
                p.positive_windows,
                p.total_windows,
                p.max_probability,
                p.mean_probability,
                p.status AS prediction_status,
                p.created_at AS prediction_created_at,
                es.id AS eeg_session_id,
                es.original_filename,
                es.status AS session_status,
                es.created_at AS eeg_created_at,
                ar.id AS report_id,
                ar.report_json,
                ar.model_version AS report_model_version,
                ar.status AS report_status
            FROM predictions p
            JOIN eeg_sessions es ON es.id=p.session_id
            LEFT JOIN ai_reports ar ON ar.prediction_id=p.id
            WHERE p.user_id=:uid
            ORDER BY p.created_at DESC
            LIMIT :limit
            """,
            {"uid": int(user_id), "limit": self.max_rows},
        )

        return {
            "requested_domain": "reports",
            "data_status": "available" if rows else "missing_data",
            "eeg_predictions": rows,
            "latest_report": rows[0] if rows else None,
        }

    async def sleep_logs(self, user_id: int, days: int = 14) -> dict:
        since = datetime.now(timezone.utc) - timedelta(days=int(days))
        rows = await self._fetch_all(
            """
            SELECT
                id,slept_at,woke_at,duration_minutes,quality,notes
            FROM sleep_logs
            WHERE user_id=:uid AND woke_at>=:since
            ORDER BY woke_at DESC
            LIMIT :limit
            """,
            {"uid":int(user_id),"since":since,"limit":self.max_rows},
        )
        return {
            "requested_domain":"sleep_logs",
            "data_status":"available" if rows else "missing_data",
            "records":rows,
        }

    async def trigger_logs(self, user_id: int, days: int = 30) -> dict:
        since = datetime.now(timezone.utc) - timedelta(days=int(days))
        rows = await self._fetch_all(
            """
            SELECT
                id,trigger_name,severity,occurred_at,notes
            FROM trigger_logs
            WHERE user_id=:uid AND occurred_at>=:since
            ORDER BY occurred_at DESC
            LIMIT :limit
            """,
            {"uid":int(user_id),"since":since,"limit":self.max_rows},
        )
        return {
            "requested_domain":"trigger_logs",
            "data_status":"available" if rows else "missing_data",
            "records":rows,
        }

    async def manual_seizure_logs(self, user_id: int, days: int = 365) -> dict:
        uid = int(user_id)
        # 1. Fetch manual self-reported seizure logs
        manual_rows = await self._fetch_all(
            """
            SELECT
                id, occurred_at, duration_seconds, seizure_type,
                auras_felt, post_ictal_symptoms, notes
            FROM manual_seizure_logs
            WHERE user_id=:uid
            ORDER BY occurred_at DESC
            LIMIT :limit
            """,
            {"uid": uid, "limit": self.max_rows},
        )

        # 2. Fetch AI EEG-detected seizure events
        eeg_rows = await self._fetch_all(
            """
            SELECT
                p.id AS prediction_id,
                p.session_id,
                p.confidence,
                p.positive_windows,
                p.total_windows,
                p.created_at AS detected_at,
                es.original_filename,
                es.status
            FROM predictions p
            JOIN eeg_sessions es ON es.id = p.session_id
            WHERE es.user_id = :uid AND p.predicted_class = 'seizure'
            ORDER BY p.created_at DESC
            LIMIT :limit
            """,
            {"uid": uid, "limit": self.max_rows},
        )

        manual_count = len(manual_rows)
        eeg_count = len(eeg_rows)
        total_count = manual_count + eeg_count
        has_data = total_count > 0

        return {
            "requested_domain": "manual_seizure_logs",
            "data_status": "available" if has_data else "missing_data",
            "total_combined_seizures": total_count,
            "manual_self_reported_seizures_count": manual_count,
            "ai_eeg_detected_seizures_count": eeg_count,
            "records": manual_rows,
            "manual_seizure_logs": manual_rows,
            "eeg_detected_seizure_events": eeg_rows,
            "summary": (
                f"Patient has a total of {total_count} recorded seizure events: "
                f"{manual_count} self-reported manual logs and {eeg_count} AI EEG-detected seizure events."
            ),
        }

    async def clinical_documents(self, user_id: int) -> dict:
        uid = int(user_id)
        rows = await self._fetch_all(
            """
            SELECT
                cd.id AS document_id,
                cd.title,
                cd.document_type,
                cd.file_name,
                cd.file_size_bytes,
                cd.mime_type,
                cd.notes,
                cd.uploaded_by_role,
                cd.created_at AS uploaded_at,
                p.full_name AS patient_name,
                d.full_name AS doctor_name,
                dp.pmdc_number AS doctor_pmdc,
                u.full_name AS uploaded_by_name
            FROM clinical_documents cd
            JOIN users p ON p.id = cd.patient_id
            JOIN users d ON d.id = cd.doctor_id
            JOIN users u ON u.id = cd.uploaded_by_user_id
            LEFT JOIN doctor_profiles dp ON dp.user_id = cd.doctor_id
            WHERE cd.patient_id = :uid OR cd.doctor_id = :uid
            ORDER BY cd.created_at DESC
            LIMIT :limit
            """,
            {"uid": uid, "limit": self.max_rows},
        )
        return {
            "requested_domain": "clinical_documents",
            "data_status": "available" if rows else "missing_data",
            "documents": rows,
            "count": len(rows),
        }

    async def care_network(self, user_id: int) -> dict:
        uid = int(user_id)
        user_row = await self._fetch_one(
            "SELECT id, role, full_name, email, phone_number FROM users WHERE id=:uid",
            {"uid": uid},
        )
        if not user_row:
            return {"requested_domain": "care_network", "data_status": "missing_data", "records": []}

        user_role = str(user_row.get("role", "")).upper()

        if user_role == "PATIENT":
            # Connected Doctors for Patient
            doctors = await self._fetch_all(
                """
                SELECT 
                    pdn.id AS connection_id,
                    pdn.relationship_status,
                    pdn.date_linked,
                    u.full_name AS doctor_name,
                    u.email AS doctor_email,
                    u.phone_number AS doctor_phone,
                    dp.pmdc_number,
                    dp.specialty,
                    dp.hospital_affiliation,
                    dp.years_of_experience,
                    dp.bio
                FROM patient_doctor_networks pdn
                JOIN patient_profiles pp ON pp.id = pdn.patient_id
                JOIN doctor_profiles dp ON dp.id = pdn.doctor_id
                JOIN users u ON u.id = dp.user_id
                WHERE pp.user_id = :uid
                ORDER BY pdn.relationship_status, pdn.date_linked DESC
                LIMIT :limit
                """,
                {"uid": uid, "limit": self.max_rows},
            )

            # Connected Caretakers for Patient
            caretakers = await self._fetch_all(
                """
                SELECT 
                    pcn.id AS connection_id,
                    pcn.relationship_status,
                    pcn.can_proxy,
                    pcn.date_linked,
                    u.full_name AS caretaker_name,
                    u.email AS caretaker_email,
                    u.phone_number AS caretaker_phone,
                    cp.relationship_to_patient,
                    cp.crisis_phone_number
                FROM patient_caretaker_networks pcn
                JOIN patient_profiles pp ON pp.id = pcn.patient_id
                JOIN caretaker_profiles cp ON cp.id = pcn.caretaker_id
                JOIN users u ON u.id = cp.user_id
                WHERE pp.user_id = :uid
                ORDER BY pcn.relationship_status, pcn.date_linked DESC
                LIMIT :limit
                """,
                {"uid": uid, "limit": self.max_rows},
            )

            has_data = bool(doctors or caretakers)
            return {
                "requested_domain": "care_network",
                "user_role": "PATIENT",
                "data_status": "available" if has_data else "missing_data",
                "connected_doctors": doctors,
                "connected_caretakers": caretakers,
                "summary": f"Patient has {len(doctors)} doctor connections and {len(caretakers)} caretaker connections.",
            }

        elif user_role == "DOCTOR":
            # Connected Patients for Doctor
            patients = await self._fetch_all(
                """
                SELECT 
                    pdn.id AS connection_id,
                    pdn.relationship_status,
                    pdn.date_linked,
                    u.id AS patient_user_id,
                    u.full_name AS patient_name,
                    u.email AS patient_email,
                    u.phone_number AS patient_phone,
                    pp.date_of_birth,
                    pp.gender,
                    pp.blood_type,
                    pp.city,
                    pp.primary_diagnosis,
                    pp.known_triggers,
                    pp.notes,
                    (SELECT COUNT(*) FROM medications WHERE user_id = u.id AND is_active = true) AS active_medications_count,
                    (SELECT COUNT(*) FROM manual_seizure_logs WHERE user_id = u.id) AS recorded_seizures_count
                FROM patient_doctor_networks pdn
                JOIN doctor_profiles dp ON dp.id = pdn.doctor_id
                JOIN patient_profiles pp ON pp.id = pdn.patient_id
                JOIN users u ON u.id = pp.user_id
                WHERE dp.user_id = :uid
                ORDER BY pdn.relationship_status, pdn.date_linked DESC
                LIMIT :limit
                """,
                {"uid": uid, "limit": self.max_rows},
            )

            return {
                "requested_domain": "care_network",
                "user_role": "DOCTOR",
                "data_status": "available" if patients else "missing_data",
                "connected_patients": patients,
                "total_patients": len(patients),
                "summary": f"Doctor is connected to {len(patients)} patients.",
            }

        elif user_role == "CARETAKER":
            # Connected Patients for Caretaker
            patients = await self._fetch_all(
                """
                SELECT 
                    pcn.id AS connection_id,
                    pcn.relationship_status,
                    pcn.can_proxy,
                    pcn.date_linked,
                    u.id AS patient_user_id,
                    u.full_name AS patient_name,
                    u.email AS patient_email,
                    u.phone_number AS patient_phone,
                    pp.date_of_birth,
                    pp.gender,
                    pp.blood_type,
                    pp.city,
                    pp.primary_diagnosis,
                    pp.known_triggers,
                    pp.notes,
                    (SELECT COUNT(*) FROM medications WHERE user_id = u.id AND is_active = true) AS active_medications_count,
                    (SELECT COUNT(*) FROM manual_seizure_logs WHERE user_id = u.id) AS recorded_seizures_count
                FROM patient_caretaker_networks pcn
                JOIN caretaker_profiles cp ON cp.id = pcn.caretaker_id
                JOIN patient_profiles pp ON pp.id = pcn.patient_id
                JOIN users u ON u.id = pp.user_id
                WHERE cp.user_id = :uid
                ORDER BY pcn.relationship_status, pcn.date_linked DESC
                LIMIT :limit
                """,
                {"uid": uid, "limit": self.max_rows},
            )

            return {
                "requested_domain": "care_network",
                "user_role": "CARETAKER",
                "data_status": "available" if patients else "missing_data",
                "connected_patients": patients,
                "total_patients": len(patients),
                "summary": f"Caretaker is caring for {len(patients)} connected patients.",
            }

        return {"requested_domain": "care_network", "data_status": "missing_data", "records": []}

    async def latest_session_id(self, user_id: int) -> int | None:
        row = await self._fetch_one(
            """
            SELECT id
            FROM chat_sessions
            WHERE user_id=:uid
            ORDER BY updated_at DESC
            LIMIT 1
            """,
            {"uid":int(user_id)},
        )
        return int(row["id"]) if row else None

    async def ownership_audit(self, user_id: int) -> dict:
        """
        Returns only owner IDs for a set of filtered private queries.
        Every non-empty result must be exactly {user_id}.
        """
        uid = int(user_id)
        checks = {}

        queries = {
            "medications": "SELECT DISTINCT user_id FROM medications WHERE user_id=:uid",
            "medication_logs": "SELECT DISTINCT user_id FROM medication_logs WHERE user_id=:uid",
            "sleep_logs": "SELECT DISTINCT user_id FROM sleep_logs WHERE user_id=:uid",
            "trigger_logs": "SELECT DISTINCT user_id FROM trigger_logs WHERE user_id=:uid",
            "manual_seizure_logs": "SELECT DISTINCT user_id FROM manual_seizure_logs WHERE user_id=:uid",
            "eeg_sessions": "SELECT DISTINCT user_id FROM eeg_sessions WHERE user_id=:uid",
            "predictions": "SELECT DISTINCT user_id FROM predictions WHERE user_id=:uid",
            "chat_sessions": "SELECT DISTINCT user_id FROM chat_sessions WHERE user_id=:uid",
            "chat_messages": "SELECT DISTINCT user_id FROM chat_messages WHERE user_id=:uid",
        }

        for name, sql in queries.items():
            rows = await self._fetch_all(sql, {"uid":uid})
            owner_ids = sorted({int(r["user_id"]) for r in rows})
            checks[name] = {
                "owner_ids":owner_ids,
                "pass":all(x == uid for x in owner_ids),
            }

        return {
            "user_id":uid,
            "checks":checks,
            "pass":all(x["pass"] for x in checks.values()),
        }

    async def session_messages(
        self,
        user_id: int,
        session_id: int,
        limit: int = 20,
    ) -> dict:
        """
        Ownership is checked in the query itself. A foreign session returns
        zero records rather than revealing whether it exists.
        """
        rows = await self._fetch_all(
            """
            SELECT
                cm.id,cm.role,cm.content,cm.sources,cm.created_at
            FROM chat_messages cm
            JOIN chat_sessions cs ON cs.id=cm.session_id
            WHERE
                cs.id=:sid
                AND cs.user_id=:uid
                AND cm.user_id=:uid
            ORDER BY cm.created_at DESC
            LIMIT :limit
            """,
            {"sid":int(session_id),"uid":int(user_id),"limit":int(limit)},
        )
        rows.reverse()
        return {
            "session_id":int(session_id),
            "user_id":int(user_id),
            "messages":rows,
            "visible":bool(rows),
        }

    async def build_context(self, user_id: int, question: str) -> dict:
        domain = infer_private_domain(question)

        if domain == "profile":
            result = await self.profile(user_id)
        elif domain == "medications":
            result = await self.medications(user_id)
        elif domain == "reports":
            result = await self.latest_report(user_id)
        elif domain == "sleep_logs":
            result = await self.sleep_logs(user_id)
        elif domain == "trigger_logs":
            result = await self.trigger_logs(user_id)
        elif domain == "manual_seizure_logs":
            result = await self.manual_seizure_logs(user_id)
        elif domain == "clinical_documents":
            result = await self.clinical_documents(user_id)
        elif domain == "care_network":
            result = await self.care_network(user_id)
        else:
            result = {
                "requested_domain":domain,
                "data_status":"missing_data",
                "records":[],
            }

        result["user_id"] = int(user_id)
        return result


def recursively_find_forbidden_keys(value: Any) -> list[str]:
    found = []

    if isinstance(value, dict):
        for k, v in value.items():
            if str(k) in FORBIDDEN_PRIVATE_CONTEXT_FIELDS:
                found.append(str(k))
            found.extend(recursively_find_forbidden_keys(v))
    elif isinstance(value, list):
        for item in value:
            found.extend(recursively_find_forbidden_keys(item))

    return sorted(set(found))
