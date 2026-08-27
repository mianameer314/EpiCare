"""
Database engine, async session factory, and declarative Base.

Sessions are created exclusively through the async_sessionmaker and are
managed by FastAPI dependencies (see app/api/deps.py) which guarantee
close + rollback on failure.
"""
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import declarative_base
from sqlalchemy.pool import NullPool

from app.core.config import settings

def _to_async_url(url: str) -> str:
    if not url:
        return ""
    cleaned = url.strip().strip("'\"")
    if cleaned.startswith("postgres://"):
        return cleaned.replace("postgres://", "postgresql+asyncpg://", 1)
    if cleaned.startswith("postgresql://") and not cleaned.startswith("postgresql+asyncpg://"):
        return cleaned.replace("postgresql://", "postgresql+asyncpg://", 1)
    return cleaned


engine = create_async_engine(
    _to_async_url(settings.DATABASE_URL),
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    pool_timeout=45,
    pool_recycle=900,
    connect_args={
        "timeout": 60,
        "command_timeout": 60,
        "server_settings": {
            "application_name": "epicare_backend",
            "tcp_keepalives_idle": "60",
            "tcp_keepalives_interval": "10",
            "tcp_keepalives_count": "5",
        },
    },
    echo=False,
)

# Separate engine for tests (Docker-managed Postgres) — NullPool keeps
# transactional test isolation clean by never reusing stale connections.
test_engine = create_async_engine(
    _to_async_url(settings.TEST_DATABASE_URL),
    pool_pre_ping=True,
    poolclass=NullPool,
    echo=False,
)

SessionLocal = async_sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
async_session_maker = SessionLocal
TestSessionLocal = async_sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)

Base = declarative_base()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency: yields an AsyncSession and guarantees cleanup.

    Rolls back any uncommitted transaction before closing so a failed
    request never leaks partial writes into the next request.
    """
    session = SessionLocal()
    try:
        yield session
    except Exception:
        await session.rollback()
        raise
    finally:
        await session.close()


async def get_test_db() -> AsyncGenerator[AsyncSession, None]:
    """Test-only dependency using the dedicated test database."""
    session = TestSessionLocal()
    try:
        yield session
    finally:
        await session.rollback()
        await session.close()
