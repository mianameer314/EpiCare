from __future__ import annotations

EXPECTED_SCHEMA = {
    "users": {"id", "role"},
    "patient_profiles": {
        "id","user_id","date_of_birth","gender","blood_type","city",
        "primary_diagnosis","known_triggers","notes","timezone"
    },
    "medications": {
        "id","user_id","prescribed_by_doctor_id","name","generic_name",
        "brand_name","dosage","frequency","intake_timing","start_date",
        "end_date","notes","is_active","created_at","updated_at"
    },
    "medication_schedules": {
        "id","medication_id","scheduled_time","days_of_week",
        "reminder_enabled","created_at","updated_at"
    },
    "medication_logs": {
        "id","schedule_id","medication_id","user_id","taken_at",
        "status","dose_taken","notes"
    },
    "sleep_logs": {
        "id","user_id","slept_at","woke_at","duration_minutes",
        "quality","notes","created_at","updated_at"
    },
    "trigger_logs": {
        "id","user_id","trigger_name","severity","occurred_at",
        "notes","created_at","updated_at"
    },
    "manual_seizure_logs": {
        "id","user_id","occurred_at","duration_seconds","seizure_type",
        "auras_felt","post_ictal_symptoms","notes","created_at","updated_at"
    },
    "eeg_sessions": {
        "id","user_id","original_filename","stored_path","file_size_bytes",
        "file_hash","status","validation_result","error_message",
        "created_at","updated_at"
    },
    "predictions": {
        "id","session_id","user_id","model_version_id","predicted_class",
        "confidence","threshold","positive_windows","total_windows",
        "max_probability","mean_probability","window_probabilities",
        "status","error_message","started_at","completed_at","created_at"
    },
    "ai_reports": {
        "id","prediction_id","report_json","model_version","status",
        "error_message","created_at","updated_at"
    },
    "chat_sessions": {
        "id","user_id","title","created_at","updated_at"
    },
    "chat_messages": {
        "id","session_id","user_id","role","content","sources","created_at"
    },
    "clinical_documents": {
        "id","patient_id","doctor_id","uploaded_by_user_id","uploaded_by_role",
        "title","document_type","file_name","file_size_bytes","mime_type",
        "notes","created_at","updated_at"
    },
}

PRIVATE_CONTEXT_DOMAINS = {
    "profile",
    "medications",
    "medication_logs",
    "reports",
    "sleep_logs",
    "trigger_logs",
    "manual_seizure_logs",
    "clinical_documents",
}

FORBIDDEN_PRIVATE_CONTEXT_FIELDS = {
    "password_hash",
    "otp_secret_hash",
    "otp_expires_at",
    "fcm_token",
    "phone_number",
    "stored_path",
    "file_hash",
}
