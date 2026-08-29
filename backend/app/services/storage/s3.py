"""S3-compatible object storage provider for Railway and production deployments."""
from __future__ import annotations
from typing import Any
import logging

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import settings
from app.services.storage.base import StorageProvider

logger = logging.getLogger(__name__)


class S3StorageProvider(StorageProvider):
    """Store application files in an AWS S3-compatible bucket."""

    def __init__(self) -> None:
        if not settings.AWS_BUCKET_NAME:
            raise RuntimeError("AWS_BUCKET_NAME must be configured when STORAGE_PROVIDER=s3")
        if not settings.AWS_ACCESS_KEY_ID or not settings.AWS_SECRET_ACCESS_KEY:
            raise RuntimeError("AWS credentials must be configured when STORAGE_PROVIDER=s3")

        boto_config = Config(
            signature_version="s3v4",
            connect_timeout=10,
            read_timeout=60,
            retries={"max_attempts": 3, "mode": "standard"},
        )

        client_kwargs: dict[str, Any] = {
            "service_name": "s3",
            "region_name": settings.AWS_REGION or "us-east-1",
            "aws_access_key_id": settings.AWS_ACCESS_KEY_ID,
            "aws_secret_access_key": settings.AWS_SECRET_ACCESS_KEY,
            "config": boto_config,
        }
        if settings.AWS_ENDPOINT_URL:
            client_kwargs["endpoint_url"] = settings.AWS_ENDPOINT_URL

        self.bucket = settings.AWS_BUCKET_NAME
        self.client = boto3.client(**client_kwargs)

    def save(self, file_bytes: bytes, key: str) -> str:
        key = key.lstrip("/")
        self.client.put_object(Bucket=self.bucket, Key=key, Body=file_bytes)
        logger.info("stored_s3_file", extra={"bucket": self.bucket, "key": key, "bytes": len(file_bytes)})
        return key

    def save_file(self, file_path_or_obj, key: str) -> str:
        from pathlib import Path
        key = key.lstrip("/")
        if isinstance(file_path_or_obj, (str, Path)):
            self.client.upload_file(str(file_path_or_obj), self.bucket, key)
        else:
            self.client.upload_fileobj(file_path_or_obj, self.bucket, key)
        logger.info("stored_s3_file_stream", extra={"bucket": self.bucket, "key": key})
        return key

    def delete(self, key: str) -> bool:
        key = key.lstrip("/")
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
        except ClientError as exc:
            error_code = str(exc.response.get("Error", {}).get("Code", ""))
            if error_code in {"404", "NoSuchKey", "NotFound"}:
                return False
            raise

        self.client.delete_object(Bucket=self.bucket, Key=key)
        logger.info("deleted_s3_file", extra={"bucket": self.bucket, "key": key})
        return True

    def exists(self, key: str) -> bool:
        key = key.lstrip("/")
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError as exc:
            error_code = str(exc.response.get("Error", {}).get("Code", ""))
            if error_code in {"403", "404", "NoSuchKey", "NotFound"}:
                from pathlib import Path
                return (Path(settings.LOCAL_STORAGE_PATH) / key).exists()
            raise

    def read(self, key: str) -> bytes:
        key = key.lstrip("/")
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
            body = response["Body"]
            try:
                return body.read()
            finally:
                body.close()
        except Exception as exc:
            from pathlib import Path
            local_fallback = Path(settings.LOCAL_STORAGE_PATH) / key
            if local_fallback.exists():
                logger.info("Found file on local disk fallback: %s", local_fallback)
                return local_fallback.read_bytes()
            logger.error("s3_read_failed key=%s bucket=%s error=%s", key, self.bucket, exc)
            raise
