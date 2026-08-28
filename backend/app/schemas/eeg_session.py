"""
EEG session schemas — upload, validation results, and session lifecycle.
"""
from enum import Enum
from typing import Annotated, Any

from pydantic import BeforeValidator, Field

from app.schemas.base import StrictDatetime, StrictModel
from app.schemas.common import PaginatedResponse


class EegSessionStatus(str, Enum):
    """Lifecycle statuses for an EEG analysis session."""

    UPLOADED = "UPLOADED"
    QUEUED = "QUEUED"
    VALIDATING = "VALIDATING"
    INVALID = "INVALID"
    PREPROCESSING = "PREPROCESSING"
    INFERENCE_RUNNING = "INFERENCE_RUNNING"
    REPORT_GENERATING = "REPORT_GENERATING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


def parse_status(value: Any) -> EegSessionStatus:
    """Accept EegSessionStatus or its string value (DB stores plain strings)."""
    if isinstance(value, EegSessionStatus):
        return value
    if isinstance(value, str):
        return EegSessionStatus(value)
    raise ValueError("must be a valid EEG session status")


StrictStatus = Annotated[EegSessionStatus, BeforeValidator(parse_status)]


class AnalysisJobOut(StrictModel):
    """Response model for an enqueued asynchronous EEG analysis job."""

    session_id: int
    status: StrictStatus
    message: str = "EEG neural analysis job started in background."
    job_id: str | None = None
    created_at: StrictDatetime | None = None



class EegValidationResult(StrictModel):
    """Validation summary returned for an uploaded EEG file."""

    valid: bool
    sampling_rate: float | None = None
    duration_seconds: float | None = None
    channels_found: int | None = None
    channels_used: int | None = None
    warnings: list[str] = Field(default_factory=list)
    preprocessing: dict | None = None
    spatial_localization: dict | None = None

    model_config = {"from_attributes": True, "extra": "allow"}


class EegSessionOut(StrictModel):
    """Response model for an EEG session."""

    id: int
    user_id: int
    original_filename: str
    file_size_bytes: int
    status: StrictStatus
    validation_result: EegValidationResult | None = None
    error_message: str | None = None
    is_shared_with_patient: bool = True
    uploaded_by_user_id: int | None = None
    created_at: StrictDatetime
    updated_at: StrictDatetime

    model_config = {"from_attributes": True, "strict": True}


class EegSessionList(PaginatedResponse[EegSessionOut]):
    """Paginated session list."""
