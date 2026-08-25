"""add pending registration certificate fields

Revision ID: 202608250001
Revises: 202608210002
Create Date: 2026-08-25 16:32:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "202608250001"
down_revision: Union[str, Sequence[str], None] = "202608210002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS pmdc_certificate_path VARCHAR(500)")
    op.execute("ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS pmdc_certificate_name VARCHAR(255)")
    op.execute("ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS pmdc_certificate_mime_type VARCHAR(100)")
    op.execute("ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS pmdc_certificate_size INTEGER")


def downgrade() -> None:
    op.drop_column("pending_registrations", "pmdc_certificate_size")
    op.drop_column("pending_registrations", "pmdc_certificate_mime_type")
    op.drop_column("pending_registrations", "pmdc_certificate_name")
    op.drop_column("pending_registrations", "pmdc_certificate_path")
