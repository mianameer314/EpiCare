"""
Clinical Document Schemas — input validation and output serialization for mutual document sharing.
"""
from datetime import datetime
from enum import Enum
from pydantic import BaseModel, ConfigDict, Field


class ClinicalDocumentType(str, Enum):
    CONSULTATION_NOTE = "CONSULTATION_NOTE"
    HEALTH_SUMMARY = "HEALTH_SUMMARY"
    EXTERNAL_LAB_MRI = "EXTERNAL_LAB_MRI"
    PRESCRIPTION_RECORD = "PRESCRIPTION_RECORD"
    OTHER = "OTHER"


class ClinicalDocumentCreate(BaseModel):
    patient_id: int = Field(..., description="Target patient user ID")
    doctor_id: int = Field(..., description="Target doctor user ID")
    title: str = Field(..., min_length=2, max_length=255, description="Document title")
    document_type: ClinicalDocumentType = Field(
        default=ClinicalDocumentType.CONSULTATION_NOTE, description="Clinical category of the document"
    )
    notes: str | None = Field(None, max_length=1000, description="Optional clinical notes / remarks")


class ClinicalDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    doctor_id: int
    uploaded_by_user_id: int
    uploaded_by_role: str
    title: str
    document_type: str
    file_name: str
    file_size_bytes: int
    mime_type: str
    notes: str | None = None
    created_at: datetime
    uploader_name: str | None = None
    patient_name: str | None = None
    doctor_name: str | None = None
