"""
Storage service — high-level API used by route handlers.

Wraps the provider abstraction with UUID key generation, hashing, and
transaction-safe rollback tracking (pending uploads are deleted if the
database transaction fails).
"""
import logging

from fastapi import UploadFile

from app.core.config import settings
from app.services.storage.base import StorageProvider
from app.services.storage.local import LocalStorageProvider
from app.services.storage.validator import (
    generate_storage_key,
    sanitize_filename,
    sha256_bytes,
)

logger = logging.getLogger(__name__)


class StorageService:
    """High-level storage facade with pending-upload rollback."""

    def __init__(self, provider: StorageProvider) -> None:
        self.provider = provider
        self._pending: list[str] = []

    def save_doctor_file(self, data: bytes, filename: str, *, photo: bool = False) -> str:
        """Save a validated doctor document/photo and return its storage key."""
        subfolder = "doctor-profile/photos" if photo else "doctor-profile/pmdc-certificates"
        key = generate_storage_key(subfolder, filename)
        self.provider.save(data, key)
        self._pending.append(key)
        return key

    def save_user_photo(self, data: bytes, filename: str) -> str:
        """Save a shared profile photo for any authenticated role."""
        key = generate_storage_key("user-profile/photos", filename)
        self.provider.save(data, key)
        self._pending.append(key)
        return key

    def save_eeg(self, file: UploadFile, data: bytes) -> tuple[str, str]:
        """Save an EEG upload from raw bytes; returns (storage_key, sha256_hash)."""
        filename = sanitize_filename(file.filename or "eeg")
        key = generate_storage_key("eeg", filename)
        self.provider.save(data, key)
        self._pending.append(key)
        return key, sha256_bytes(data)

    def save_eeg_file(self, file_path_or_obj, filename: str, sha256_hash: str) -> tuple[str, str]:
        """Save an EEG upload directly from disk/stream; returns (storage_key, sha256_hash)."""
        clean_filename = sanitize_filename(filename or "eeg")
        key = generate_storage_key("eeg", clean_filename)
        self.provider.save_file(file_path_or_obj, key)
        self._pending.append(key)
        return key, sha256_hash

    def save_spectrogram(self, data: bytes, session_id: int) -> str:
        """Save a generated spectrogram image."""
        key = f"spectrograms/session_{session_id}.png"
        self.provider.save(data, key)
        self._pending.append(key)
        return key

    def save_report(self, data: bytes, prediction_id: int) -> str:
        """Save an exported report artifact."""
        key = f"reports/prediction_{prediction_id}.pdf"
        self.provider.save(data, key)
        self._pending.append(key)
        return key

    def save_rag_document(self, data: bytes, filename: str) -> str:
        """Save an uploaded RAG reference document (Finding 9)."""
        clean_name = sanitize_filename(filename or "document.pdf")
        key = generate_storage_key("rag/documents", clean_name)
        self.provider.save(data, key)
        self._pending.append(key)
        return key

    def save_clinical_document(self, data: bytes, filename: str) -> str:
        """Save a clinical document exchanged between doctor and patient."""
        clean_name = sanitize_filename(filename or "document.pdf")
        key = generate_storage_key("clinical-documents", clean_name)
        self.provider.save(data, key)
        self._pending.append(key)
        return key

    def read(self, key: str) -> bytes:
        return self.provider.read(key)

    def delete(self, key: str) -> bool:
        return self.provider.delete(key)

    def exists(self, key: str) -> bool:
        return self.provider.exists(key)

    def clear_pending(self) -> None:
        """Clear pending list after a successful DB commit."""
        self._pending.clear()

    def rollback_uploads(self) -> None:
        """Delete every pending upload (DB transaction failed)."""
        for key in list(self._pending):
            try:
                self.provider.delete(key)
            except Exception as exc:
                logger.error("Rollback failed for key %s: %s", key, exc)
        self._pending.clear()


_service: StorageService | None = None


def get_storage_service() -> StorageService:
    """Get the singleton StorageService (provider chosen from settings)."""
    global _service
    if _service is not None:
        return _service

    raw_provider = settings.STORAGE_PROVIDER or "local"
    provider_name = str(raw_provider).strip().strip("'\"").lower()
    if not provider_name or provider_name in ("local", ""):
        provider: StorageProvider = LocalStorageProvider()
    elif provider_name == "s3":
        from app.services.storage.s3 import S3StorageProvider

        provider = S3StorageProvider()
    else:
        raise ValueError(f"Unknown STORAGE_PROVIDER: '{provider_name}'. Supported values: 'local', 's3'")

    _service = StorageService(provider)
    logger.info("storage_service_ready", extra={"provider": provider_name})
    return _service
