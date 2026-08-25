"""add clinical documents and eeg sharing

Revision ID: 202608250002
Revises: 202608250001
Create Date: 2026-08-25 17:20:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "202608250002"
down_revision: Union[str, Sequence[str], None] = "202608250001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create clinical_documents table
    op.create_table(
        "clinical_documents",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("doctor_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("uploaded_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("uploaded_by_role", sa.String(length=20), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("document_type", sa.String(length=50), server_default="CONSULTATION_NOTE", nullable=False),
        sa.Column("file_path", sa.String(length=500), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_clinical_documents_patient_doctor", "clinical_documents", ["patient_id", "doctor_id"])
    op.create_index("ix_clinical_documents_uploaded_by", "clinical_documents", ["uploaded_by_user_id"])

    # 2. Add columns to eeg_sessions
    op.execute("ALTER TABLE eeg_sessions ADD COLUMN IF NOT EXISTS is_shared_with_patient BOOLEAN NOT NULL DEFAULT TRUE")
    op.execute("ALTER TABLE eeg_sessions ADD COLUMN IF NOT EXISTS uploaded_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL")


def downgrade() -> None:
    op.drop_column("eeg_sessions", "uploaded_by_user_id")
    op.drop_column("eeg_sessions", "is_shared_with_patient")
    op.drop_index("ix_clinical_documents_uploaded_by", table_name="clinical_documents")
    op.drop_index("ix_clinical_documents_patient_doctor", table_name="clinical_documents")
    op.drop_table("clinical_documents")
