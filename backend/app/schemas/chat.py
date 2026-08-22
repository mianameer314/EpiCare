"""
Chat and recommendation schemas.
"""
from pydantic import Field

from app.schemas.base import StrictDatetime, StrictModel


# ------------------------------------------------------------------
# Chat
# ------------------------------------------------------------------

class ChatSessionCreate(StrictModel):
    """Request body for creating a chat session."""

    title: str = "New chat"


class ChatSessionOut(StrictModel):
    """Response model for a chat session."""

    id: int
    user_id: int
    title: str
    message_count: int = 0
    last_message: str | None = None
    created_at: StrictDatetime
    updated_at: StrictDatetime

    model_config = {"from_attributes": True, "strict": True}


class ChatMessageCreate(StrictModel):
    """Request body for sending a chat message."""

    content: str = Field(..., min_length=1, max_length=4000)
    session_id: int | None = None


class ChatSource(StrictModel):
    """Pipeline-owned trusted source metadata for a chatbot answer."""

    source_id: str | None = None
    organization: str | None = None
    title: str
    url: str | None = None
    snippet: str = ""


class ChatMessageOut(StrictModel):
    """Response model for a chat message (assistant replies include sources)."""

    id: int
    session_id: int
    role: str
    content: str
    sources: list[ChatSource] | None = None
    created_at: StrictDatetime

    model_config = {"from_attributes": True, "strict": True}


# ------------------------------------------------------------------
# Recommendations
# ------------------------------------------------------------------

class RecommendationOut(StrictModel):
    """Response model for a recommendation."""

    id: int
    user_id: int
    category: str
    title: str
    body: str
    rationale: str | None
    evidence_tags: list[str] | None
    is_dismissed: bool
    created_at: StrictDatetime

    model_config = {"from_attributes": True, "strict": True}
