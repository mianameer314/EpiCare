"""
Clinical Document Model — secure mutual file exchange between Patients and Doctors.
"""
from typing import TYPE_CHECKING
from sqlalchemy import BigInteger, ForeignKey, Integer, String, Text, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.user import User


class ClinicalDocument(TimestampMixin, Base):
    __tablename__ = "clinical_documents"
    __table_args__ = (
        Index("ix_clinical_documents_patient_doctor", "patient_id", "doctor_id"),
        Index("ix_clinical_documents_uploaded_by", "uploaded_by_user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    uploaded_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    uploaded_by_role: Mapped[str] = mapped_column(String(20), nullable=False)  # "PATIENT" | "DOCTOR"
    
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    document_type: Mapped[str] = mapped_column(
        String(50), default="CONSULTATION_NOTE", server_default="CONSULTATION_NOTE", nullable=False
    )  # "CONSULTATION_NOTE", "HEALTH_SUMMARY", "EXTERNAL_LAB_MRI", "PRESCRIPTION_RECORD", "OTHER"
    
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relationships
    patient: Mapped["User"] = relationship("User", foreign_keys=[patient_id])
    doctor: Mapped["User"] = relationship("User", foreign_keys=[doctor_id])
    uploaded_by: Mapped["User"] = relationship("User", foreign_keys=[uploaded_by_user_id])
