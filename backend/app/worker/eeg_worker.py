"""
EpiCare EEG Standalone Background Worker.
Continuously consumes and processes EEG analysis tasks from the Redis queue.

Usage:
    python -m app.worker.eeg_worker
"""
import asyncio
import json
import logging
import os
import signal
import sys
from typing import Any

import redis.asyncio as aioredis

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.eeg_session import EegSession
from app.schemas.eeg_session import EegSessionStatus
from app.services.eeg_session import get_session, run_background_session_analysis
from app.worker.queue import (
    REDIS_EEG_QUEUE_KEY,
    clear_cancellation_flag,
    get_redis_client,
    is_job_cancelled,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
)
logger = logging.getLogger("app.worker.eeg_worker")

WORKER_CONCURRENCY = settings.EEG_WORKER_CONCURRENCY
_shutdown_event = asyncio.Event()


async def process_job(payload: dict[str, Any], semaphore: asyncio.Semaphore) -> None:
    """Process a single EEG analysis job with concurrency throttling."""
    async with semaphore:
        session_id = payload.get("session_id")
        user_id = payload.get("user_id")
        job_id = payload.get("job_id", f"eeg_{session_id}")

        if not session_id or not user_id:
            logger.error("Malformed job payload received: %s", payload)
            return

        logger.info("Starting analysis for job %s (session: %s, user: %s)", job_id, session_id, user_id)

        # Check if job was cancelled before we started
        if await is_job_cancelled(session_id):
            logger.info("Job %s was cancelled before execution. Resetting session to UPLOADED.", job_id)
            await clear_cancellation_flag(session_id)
            async with SessionLocal() as db:
                session = await get_session(db, session_id, user_id)
                if session and session.status != EegSessionStatus.COMPLETED.value:
                    session.status = EegSessionStatus.UPLOADED.value
                    await db.commit()
            return

        try:
            await run_background_session_analysis(session_id, user_id)
            logger.info("Completed analysis for job %s (session: %s)", job_id, session_id)
        except Exception as exc:
            logger.error("Error processing job %s: %s", job_id, exc, exc_info=True)
        finally:
            await clear_cancellation_flag(session_id)


async def worker_loop() -> None:
    """Main consumer loop polling tasks from Redis."""
    if not settings.REDIS_URL:
        logger.info("Redis queue not configured — EEG processing using in-process async worker.")
        return

    logger.info("EpiCare EEG Worker starting (Concurrency: %d, Redis: %s)", WORKER_CONCURRENCY, settings.REDIS_URL)
    
    semaphore = asyncio.Semaphore(WORKER_CONCURRENCY)
    running_tasks: set[asyncio.Task] = set()

    # Wait for Redis connection
    retry_count = 0
    while not _shutdown_event.is_set():
        try:
            client = await get_redis_client()
            if client:
                await client.ping()
                break
        except Exception:
            pass
        
        retry_count += 1
        if retry_count == 1:
            logger.info("Redis broker offline at %s — EEG pipeline is active via in-memory fallback.", settings.REDIS_URL)
        elif retry_count % 12 == 0:  # Log only once every minute
            logger.debug("Still waiting for Redis at %s...", settings.REDIS_URL)
        
        await asyncio.sleep(5.0)

    if _shutdown_event.is_set():
        return

    logger.info("Worker successfully connected to Redis! Listening on queue '%s'", REDIS_EEG_QUEUE_KEY)


    while not _shutdown_event.is_set():
        try:
            client = await get_redis_client()
            if client is None:
                await asyncio.sleep(2.0)
                continue

            # BLPOP with 1-second timeout allows checking _shutdown_event
            result = await client.blpop(REDIS_EEG_QUEUE_KEY, timeout=1.0)
            if result is None:
                continue

            _queue_name, raw_data = result
            payload = json.loads(raw_data)

            # Spawn job processing task
            task = asyncio.create_task(process_job(payload, semaphore))
            running_tasks.add(task)
            task.add_done_callback(running_tasks.discard)

        except asyncio.CancelledError:
            break
        except (aioredis.ConnectionError, aioredis.TimeoutError) as exc:
            logger.warning("Redis connection lost (%s). Reconnecting in 3s...", exc)
            await asyncio.sleep(3.0)
        except Exception as exc:
            logger.error("Worker loop exception: %s", exc)
            await asyncio.sleep(1.0)

    # Graceful shutdown: wait for active tasks
    if running_tasks:
        logger.info("Worker shutting down: waiting for %d active tasks to complete...", len(running_tasks))
        await asyncio.gather(*running_tasks, return_exceptions=True)
    logger.info("EpiCare EEG Worker stopped cleanly.")


def main() -> None:
    """Entry point with signal handling."""
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

    def _handle_signal(*_args: Any) -> None:
        logger.info("Shutdown signal received. Initiating graceful worker exit...")
        _shutdown_event.set()

    if sys.platform != "win32":
        loop.add_signal_handler(signal.SIGINT, _handle_signal)
        loop.add_signal_handler(signal.SIGTERM, _handle_signal)
    else:
        signal.signal(signal.SIGINT, _handle_signal)
        signal.signal(signal.SIGTERM, _handle_signal)

    try:
        loop.run_until_complete(worker_loop())
    finally:
        loop.close()


if __name__ == "__main__":
    main()
