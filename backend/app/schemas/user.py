"""
User schemas — authentication, registration, and profile management.
"""
import re
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import EmailStr, Field, BeforeValidator, field_validator

from app.schemas.base import StrictDatetime, StrictModel
from app.models.enums import UserRole

def parse_user_role(value: Any) -> UserRole:
    if isinstance(value, UserRole):
        return value
    if isinstance(value, str):
        try:
            return UserRole(value.upper())
        except ValueError:
            pass
    raise ValueError("Invalid UserRole")

StrictUserRole = Annotated[UserRole, BeforeValidator(parse_user_role)]


# ------------------------------------------------------------------
# Registration
# ------------------------------------------------------------------

PublicRole = Literal[UserRole.PATIENT, UserRole.DOCTOR, UserRole.CARETAKER]

class UserRegister(StrictModel):
    """Request body for public user registration."""

    email: EmailStr
    password: str = Field(..., min_length=8)
    phone_number: str = Field(..., pattern=r"^\+?[0-9]{7,15}$", min_length=7, max_length=20)
    full_name: str = Field(..., min_length=1, max_length=150)
    role: PublicRole = Field(default=UserRole.PATIENT)
    
    # Fields for doctor registration
    pmdc_number: str | None = Field(None, description="Required if role is DOCTOR")
    certificate_base64: str | None = Field(None, description="Base64 encoded PMDC certificate/card (Required if role is DOCTOR)")
    certificate_name: str | None = Field(None, description="Original filename of PMDC certificate")

    @field_validator("phone_number", mode="before")
    def clean_phone_number(cls, v: Any) -> Any:
        if isinstance(v, str):
            v = v.strip()
            if not v:
                return v
            return re.sub(r"[\s\-()]", "", v)
        return v


# ------------------------------------------------------------------
# Login
# ------------------------------------------------------------------

class LoginRequest(StrictModel):
    """Request body for login."""

    email: EmailStr
    password: str


# ------------------------------------------------------------------
# Profile Update
# ------------------------------------------------------------------

class UserProfileUpdate(StrictModel):
    """User updating their own account fields."""

    full_name: str | None = Field(None, min_length=1, max_length=150)
    phone_number: str | None = Field(None, pattern=r"^\+?[0-9]{7,15}$", min_length=7, max_length=20)

    @field_validator("phone_number", mode="before")
    def clean_phone_number(cls, v: Any) -> Any:
        if isinstance(v, str):
            v = v.strip()
            if not v:
                return None
            return re.sub(r"[\s\-()]", "", v)
        return v


# ------------------------------------------------------------------
# Change Password
# ------------------------------------------------------------------

class ChangePasswordRequest(StrictModel):
    """Request to change password."""

    current_password: str
    new_password: str = Field(..., min_length=8)


# ------------------------------------------------------------------
# Email Verification (OTP)
# ------------------------------------------------------------------

class VerifyOTPRequest(StrictModel):
    """Request body to verify OTP."""

    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)


class ResendOTPRequest(StrictModel):
    """Request body to resend OTP."""

    email: EmailStr


# ------------------------------------------------------------------
# Password Reset
# ------------------------------------------------------------------

class ForgotPasswordRequest(StrictModel):
    """Request to initiate password reset."""
    
    email: EmailStr


class VerifyResetOTPRequest(StrictModel):
    """Request to verify OTP before setting new password."""
    
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)


class ResetPasswordRequest(StrictModel):
    """Request to complete password reset."""
    
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=8)


# ------------------------------------------------------------------
# User Response
# ------------------------------------------------------------------

class UserOut(StrictModel):
    """Response model (never exposes password or internal storage paths - Finding 7)."""

    id: int
    email: EmailStr
    phone_number: str | None
    full_name: str
    profile_photo_available: bool = False
    profile_photo_url: str | None = None
    role: StrictUserRole
    is_active: bool
    is_email_verified: bool
    is_phone_verified: bool
    created_at: StrictDatetime
    updated_at: StrictDatetime

    model_config = {"from_attributes": True, "strict": True}


# ------------------------------------------------------------------
# Authentication
# ------------------------------------------------------------------

class Token(StrictModel):
    """JWT response."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenPayload(StrictModel):
    """Decoded JWT payload."""

    sub: str  # email
    type: str  # access | refresh
    exp: int
