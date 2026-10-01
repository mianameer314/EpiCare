"""
Application configuration.
Loads all configuration from environment variables (.env locally, container vars in production).
"""
import os
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ==========================================================
    # Application
    # ==========================================================
    APP_NAME: str = "EpiCare AI"
    APP_ENV: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"

    # ==========================================================
    # Database (async driver)
    # ==========================================================
    DATABASE_URL: str = ""
    TEST_DATABASE_URL: str = "postgresql+asyncpg://epicare:epicare@localhost:5432/epicare_test"
    REDIS_URL: str = "redis://localhost:6379"
    REDIS_EEG_QUEUE_KEY: str = "epicare:queue:eeg_analysis"
    REDIS_CANCEL_KEY_PREFIX: str = "epicare:cancel:eeg:"
    REDIS_CONNECT_TIMEOUT_SEC: float = 0.5
    EEG_WORKER_CONCURRENCY: int = 4

    # ==========================================================
    # JWT
    # ==========================================================
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_EXPIRY_MINUTES: int = 30
    JWT_REFRESH_EXPIRY_DAYS: int = 7
    JWT_ISSUER: str = "epicare-api"
    JWT_AUDIENCE: str = "epicare-client"
    COOKIE_SAMESITE: str = "lax"  # Set to "none" for cross-origin deployments (e.g. Vercel frontend + Render backend)
    COOKIE_SECURE: bool | None = None
    COOKIE_DOMAIN: str | None = None

    # ==========================================================
    # Proxy / Network Security
    # ==========================================================
    TRUST_PROXY_HEADERS: bool = False
    TRUSTED_PROXY_IPS: str = "127.0.0.1"

    # ==========================================================
    # CORS
    # ==========================================================
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"
    VITE_FRONTEND_URL: str = "http://localhost:5173"

    # ==========================================================
    # Storage
    # ==========================================================
    STORAGE_PROVIDER: str = "local"
    LOCAL_STORAGE_PATH: str = "storage"
    EEG_MAX_SIZE_MB: int = 200
    ALLOWED_EEG_EXTENSIONS: str = ".edf,.csv"

    # ==========================================================
    # AWS S3 (only when STORAGE_PROVIDER=s3)
    # ==========================================================
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "us-east-1"
    AWS_BUCKET_NAME: str = ""
    AWS_ENDPOINT_URL: str = ""

    # ==========================================================
    # Model Registry + ONNX Runtime
    # ==========================================================
    MODEL_ROOT: str = "models/seizure_detector"
    MODEL_NAME: str = "EpiCareFusion"
    ONNX_INTRA_OP_THREADS: int = 4
    ONNX_INTER_OP_THREADS: int = 2

    # ==========================================================
    # AI / LLM (OpenAI-compatible)
    # ==========================================================
    OPENAI_API_KEY: str = ""
    LLM_MODEL: str = ""
    EMBEDDING_MODEL: str = ""

    # ==========================================================
    # pgvector
    # ==========================================================
    VECTOR_DIMENSION: int = 1536

    # ==========================================================
    # Emergency SOS
    # ==========================================================
    SOS_PROVIDER: str = "firebase"  # 'email', 'firebase', 'whatsapp', or 'twilio'
    
    # Firebase Cloud Messaging & Web Push
    FIREBASE_CREDENTIALS_PATH: str = ""
    FIREBASE_CREDENTIALS_JSON: str = ""
    FIREBASE_PROJECT_ID: str = "epicare-2fc46"
    FIREBASE_WEB_API_KEY: str = ""
    FIREBASE_WEB_AUTH_DOMAIN: str = ""
    FIREBASE_STORAGE_BUCKET: str = ""
    FIREBASE_MESSAGING_SENDER_ID: str = ""
    FIREBASE_WEB_APP_ID: str = ""
    FIREBASE_WEB_VAPID_KEY: str = ""
    
    # WhatsApp (Meta Cloud API)
    WHATSAPP_TOKEN: str = ""
    WHATSAPP_PHONE_ID: str = ""
    
    # Twilio (Legacy/Optional)
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_FROM_NUMBER: str = ""

    # ==========================================================
    # APScheduler
    # ==========================================================
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_JOBSTORE_URL: str = ""

    # ==========================================================
    # Email / Mailer
    # ==========================================================
    MAIL_USERNAME: str = ""
    MAIL_PASSWORD: str = ""
    MAIL_FROM: str = ""
    MAIL_SERVER: str = ""
    MAIL_PORT: int = 587
    MAIL_FROM_NAME: str = "EpiCare"
    MAIL_STARTTLS: bool = True
    MAIL_SSL_TLS: bool = False

    # Gmail API over HTTPS (used when SMTP is blocked, e.g. on Railway)
    GMAIL_CLIENT_ID: str = ""
    GMAIL_CLIENT_SECRET: str = ""
    GMAIL_REFRESH_TOKEN: str = ""

    # ==========================================================
    # RAG Runtime Configuration
    # ==========================================================
    RAG_ENABLED: bool = True
    RAG_ARTIFACT_ROOT: str = "rag/artifacts/retrieval/rag04_minilm_frozen_v1"
    RAG_SOURCE_REGISTRY: str = "rag/source_registry/trusted_sources.csv"
    RAG_LLM_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    RAG_LLM_BASE_URL: str = "https://api.openai.com/v1"
    RAG_LLM_MODEL: str = "gpt-4o-mini"
    RAG_ALLOW_REMOTE_PRIVATE_CONTEXT: bool = True
    RAG_MAX_USER_TURNS: int = 8
    RAG_MAX_USER_VISIBLE_SOURCES: int = 3

    # ==========================================================
    # Admin diagnostics and Superuser
    # ==========================================================
    ADMIN_API_KEY: str = "dev-admin-api-key"
    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""
    ADMIN_PHONE_NUMBER: str = ""
    ADMIN_FULL_NAME: str = "System Administrator"

    # ==========================================================
    # Background Jobs
    # ==========================================================
    # (legacy flag kept for compatibility; scheduler uses SCHEDULER_ENABLED)

    @model_validator(mode="after")
    def normalize_settings(self) -> "Settings":
        """Clean and normalize environment variable strings."""
        if self.REDIS_URL:
            cleaned_redis = self.REDIS_URL.strip().strip("'\"")
            if cleaned_redis.lower() in ("", "none", "null", "disabled", "false"):
                self.REDIS_URL = ""
            elif not any(cleaned_redis.startswith(p) for p in ("redis://", "rediss://", "unix://")):
                self.REDIS_URL = f"redis://{cleaned_redis}"
            else:
                self.REDIS_URL = cleaned_redis

        if self.GMAIL_CLIENT_ID:
            self.GMAIL_CLIENT_ID = self.GMAIL_CLIENT_ID.strip().strip("'\"")
        if self.GMAIL_CLIENT_SECRET:
            self.GMAIL_CLIENT_SECRET = self.GMAIL_CLIENT_SECRET.strip().strip("'\"")
        if self.GMAIL_REFRESH_TOKEN:
            self.GMAIL_REFRESH_TOKEN = self.GMAIL_REFRESH_TOKEN.strip().strip("'\"")
        if self.MAIL_FROM:
            self.MAIL_FROM = self.MAIL_FROM.strip().strip("'\"")
        if self.MAIL_USERNAME:
            self.MAIL_USERNAME = self.MAIL_USERNAME.strip().strip("'\"")
        if self.MAIL_PASSWORD:
            self.MAIL_PASSWORD = self.MAIL_PASSWORD.strip().strip("'\"")
        if self.MAIL_SERVER:
            self.MAIL_SERVER = self.MAIL_SERVER.strip().strip("'\"")
        if self.STORAGE_PROVIDER:
            self.STORAGE_PROVIDER = self.STORAGE_PROVIDER.strip().strip("'\"").lower()
        if self.LOCAL_STORAGE_PATH:
            self.LOCAL_STORAGE_PATH = self.LOCAL_STORAGE_PATH.strip().strip("'\"")
        if self.ALLOWED_EEG_EXTENSIONS:
            self.ALLOWED_EEG_EXTENSIONS = self.ALLOWED_EEG_EXTENSIONS.strip().strip("'\"")
        if self.AWS_ACCESS_KEY_ID:
            self.AWS_ACCESS_KEY_ID = self.AWS_ACCESS_KEY_ID.strip().strip("'\"")
        if self.AWS_SECRET_ACCESS_KEY:
            self.AWS_SECRET_ACCESS_KEY = self.AWS_SECRET_ACCESS_KEY.strip().strip("'\"")
        if self.AWS_REGION:
            self.AWS_REGION = self.AWS_REGION.strip().strip("'\"")
        if self.AWS_BUCKET_NAME:
            self.AWS_BUCKET_NAME = self.AWS_BUCKET_NAME.strip().strip("'\"")
        if self.AWS_ENDPOINT_URL:
            self.AWS_ENDPOINT_URL = self.AWS_ENDPOINT_URL.strip().strip("'\"")
        if self.MODEL_ROOT:
            self.MODEL_ROOT = self.MODEL_ROOT.strip().strip("'\"")

        # Clean Database URL: ensure async driver for create_async_engine
        if self.DATABASE_URL:
            cleaned_db = self.DATABASE_URL.strip().strip("'\"")
            for prefix in (
                "postgresql+asyncpg://",
                "postgresql+psycopg://",
                "postgresql+psycopg2://",
                "postgres://",
                "postgresql://",
            ):
                if cleaned_db.startswith(prefix):
                    cleaned_db = "postgresql+asyncpg://" + cleaned_db[len(prefix):]
                    break
            self.DATABASE_URL = cleaned_db

        if self.TEST_DATABASE_URL:
            cleaned_test = self.TEST_DATABASE_URL.strip().strip("'\"")
            for prefix in (
                "postgresql+asyncpg://",
                "postgresql+psycopg://",
                "postgresql+psycopg2://",
                "postgres://",
                "postgresql://",
            ):
                if cleaned_test.startswith(prefix):
                    cleaned_test = "postgresql+asyncpg://" + cleaned_test[len(prefix):]
                    break
            self.TEST_DATABASE_URL = cleaned_test

        return self

    @model_validator(mode="after")
    def validate_production(self) -> "Settings":
        """Fail-secure validation for production environment (Findings 5, 8, 24)."""
        if self.APP_ENV == "production":
            if not self.JWT_SECRET or len(self.JWT_SECRET) < 32:
                raise ValueError("JWT_SECRET must be at least 32 characters in production")
            if self.DEBUG:
                raise ValueError("DEBUG must be False in production")
            if not self.DATABASE_URL or "sqlite" in self.DATABASE_URL:
                raise ValueError("DATABASE_URL is required and cannot be SQLite in production")
            if not self.CORS_ORIGINS or "*" in self.CORS_ORIGINS or "localhost" in self.CORS_ORIGINS or "127.0.0.1" in self.CORS_ORIGINS:
                raise ValueError("Production CORS_ORIGINS must be explicit and cannot allow wildcard (*) or localhost")
            if self.SOS_PROVIDER == "firebase" and not self.FIREBASE_CREDENTIALS_PATH and not self.FIREBASE_CREDENTIALS_JSON and not os.environ.get("FIREBASE_CREDENTIALS_JSON"):
                raise ValueError("Firebase requires service-account credentials in production")
        return self

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()

