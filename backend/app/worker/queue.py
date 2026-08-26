"""
Redis Task Queue Manager for EpiCare ML Pipelines.
Provides distributed job queueing with seamless in-process async fallback (Finding 3).
"""
import asyncio
import json
import logging
import time
import uuid
from typing import Any

import redis.asyncio as aioredis

from app.core.config import settings

logger = logging.getLogger(__name__)

REDIS_EEG_QUEUE_KEY = settings.REDIS_EEG_QUEUE_KEY
REDIS_CANCEL_KEY_PREFIX = settings.REDIS_CANCEL_KEY_PREFIX
REDIS_CONNECT_TIMEOUT_SEC = settings.REDIS_CONNECT_TIMEOUT_SEC

# In-memory tracking of active tasks for local fallback execution
_active_local_tasks: dict[int, asyncio.Task] = {}
_redis_client: aioredis.Redis | None = None
_redis_healthy: bool | None = None
_redis_logged_unavail: bool = False


async def get_redis_client() -> aioredis.Redis | None:
    """Obtain or initialize the async Redis client."""
    global _redis_client, _redis_healthy, _redis_logged_unavail
    if not settings.REDIS_URL:
        _redis_healthy = False
        return None

    if _redis_client is None:
        try:
            _redis_client = aioredis.from_url(
                settings.REDIS_URL,
                decode_responses=True,
                socket_connect_timeout=REDIS_CONNECT_TIMEOUT_SEC,
            )
        except Exception as exc:
            if not _redis_logged_unavail:
                logger.info("Redis broker not available (%s) — using in-process task fallback", exc)
                _redis_logged_unavail = True
            _redis_client = None
            _redis_healthy = False
            return None
    return _redis_client


async def check_redis_health() -> bool:
    """Check if Redis broker is reachable with a strict timeout."""
    global _redis_healthy
    if not settings.REDIS_URL:
        _redis_healthy = False
        return False
    try:
        client = await get_redis_client()
        if client is None:
            _redis_healthy = False
            return False
        await asyncio.wait_for(client.ping(), timeout=REDIS_CONNECT_TIMEOUT_SEC)
        _redis_healthy = True
        return True
    except Exception:
        _redis_healthy = False
        return False



async def enqueue_analysis_job(session_id: int, user_id: int) -> dict[str, Any]:
    """
    Enqueue an EEG analysis job.
    Routes to Redis if available, or seamlessly delegates to the local in-process worker queue.
    """
    job_id = f"eeg_job_{session_id}_{uuid.uuid4().hex[:6]}"
    payload = {
        "job_id": job_id,
        "session_id": session_id,
        "user_id": user_id,
        "enqueued_at": time.time(),
    }

    # Cancel any previously running in-memory task for this session
    old_task = _active_local_tasks.pop(session_id, None)
    if old_task and not old_task.done():
        old_task.cancel()

    is_online = await check_redis_health()
    if is_online:
        try:
            client = await get_redis_client()
            if client:
                await client.rpush(REDIS_EEG_QUEUE_KEY, json.dumps(payload))
                logger.info(
                    "eeg_job_enqueued_redis",
                    extra={"session_id": session_id, "user_id": user_id, "job_id": job_id},
                )
                return {"engine": "redis", "job_id": job_id, "session_id": session_id}
        except Exception as exc:
            logger.warning(
                "Redis rpush failed (%s), falling back to in-process worker",
                exc,
                extra={"session_id": session_id},
            )

    # In-process Fallback Mode
    from app.services.eeg_session import run_background_session_analysis
    task = asyncio.create_task(run_background_session_analysis(session_id, user_id))
    _active_local_tasks[session_id] = task

    logger.info(
        "eeg_job_enqueued_in_process_fallback",
        extra={"session_id": session_id, "user_id": user_id, "job_id": job_id},
    )
    return {"engine": "in_process", "job_id": job_id, "session_id": session_id}


async def cancel_analysis_job(session_id: int) -> bool:
    """
    Signal cancellation for an active or queued analysis job.
    Cancels the local in-memory task and sets a Redis cancellation flag.
    """
    cancelled = False

    # 1. Cancel local task if active
    task = _active_local_tasks.pop(session_id, None)
    if task and not task.done():
        task.cancel()
        cancelled = True
        logger.info("local_eeg_task_cancelled", extra={"session_id": session_id})

    # 2. Set Redis cancellation flag with 10-minute expiry
    try:
        client = await get_redis_client()
        if client and _redis_healthy:
            cancel_key = f"{REDIS_CANCEL_KEY_PREFIX}{session_id}"
            await client.set(cancel_key, "1", ex=600)
            cancelled = True
            logger.info("redis_eeg_cancellation_flag_set", extra={"session_id": session_id})
    except Exception as exc:
        logger.warning("Failed to set Redis cancellation flag: %s", exc)

    return cancelled


async def is_job_cancelled(session_id: int) -> bool:
    """Check whether a session analysis job has been flagged as cancelled in Redis."""
    try:
        client = await get_redis_client()
        if client and _redis_healthy:
            cancel_key = f"{REDIS_CANCEL_KEY_PREFIX}{session_id}"
            val = await client.get(cancel_key)
            return val is not None
    except Exception:
        pass
    return False


async def clear_cancellation_flag(session_id: int) -> None:
    """Clean up cancellation flag in Redis once handled."""
    try:
        client = await get_redis_client()
        if client and _redis_healthy:
            cancel_key = f"{REDIS_CANCEL_KEY_PREFIX}{session_id}"
            await client.delete(cancel_key)
    except Exception:
        pass


def unregister_local_task(session_id: int) -> None:
    """Remove a finished local task from registry."""
    _active_local_tasks.pop(session_id, None)
