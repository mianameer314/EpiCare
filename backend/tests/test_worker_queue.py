"""
Automated unit and integration tests for EpiCare Redis task queue and background worker (Finding 3).
Tests both Redis distributed mode and in-process fallback execution.
"""
import asyncio
import json
from unittest.mock import AsyncMock, patch

import pytest

from app.schemas.eeg_session import EegSessionStatus
from app.worker.queue import (
    REDIS_CANCEL_KEY_PREFIX,
    REDIS_EEG_QUEUE_KEY,
    cancel_analysis_job,
    clear_cancellation_flag,
    enqueue_analysis_job,
    is_job_cancelled,
)
from app.worker.eeg_worker import process_job


@pytest.mark.asyncio
async def test_enqueue_in_process_fallback_when_redis_offline():
    """Verify that when Redis is offline, jobs route seamlessly to in-process async worker."""
    with patch("app.worker.queue.check_redis_health", new_callable=AsyncMock, return_value=False):
        with patch("app.services.eeg_session.run_background_session_analysis", new_callable=AsyncMock) as mock_worker:
            res = await enqueue_analysis_job(session_id=999, user_id=1)
            assert res["engine"] == "in_process"
            assert res["session_id"] == 999
            assert "job_id" in res

            # Yield control to let the spawned task start
            await asyncio.sleep(0.05)
            mock_worker.assert_called_once_with(999, 1)


@pytest.mark.asyncio
async def test_enqueue_routes_to_redis_when_online():
    """Verify that when Redis is online, payload is pushed to epicare:queue:eeg_analysis."""
    mock_redis = AsyncMock()
    mock_redis.ping = AsyncMock(return_value=True)
    mock_redis.rpush = AsyncMock(return_value=1)

    with patch("app.worker.queue.check_redis_health", new_callable=AsyncMock, return_value=True):
        with patch("app.worker.queue.get_redis_client", new_callable=AsyncMock, return_value=mock_redis):
            res = await enqueue_analysis_job(session_id=888, user_id=2)
            assert res["engine"] == "redis"
            assert res["session_id"] == 888

            mock_redis.rpush.assert_called_once()
            args, _ = mock_redis.rpush.call_args
            assert args[0] == REDIS_EEG_QUEUE_KEY
            payload = json.loads(args[1])
            assert payload["session_id"] == 888
            assert payload["user_id"] == 2


@pytest.mark.asyncio
async def test_cancel_analysis_job_local_and_redis():
    """Verify cooperative cancellation for local tasks and Redis cancellation flag."""
    mock_redis = AsyncMock()
    mock_redis.set = AsyncMock(return_value=True)
    mock_redis.get = AsyncMock(return_value="1")
    mock_redis.delete = AsyncMock(return_value=1)

    # Setup dummy running task
    async def dummy_slow_work():
        await asyncio.sleep(10)

    task = asyncio.create_task(dummy_slow_work())
    from app.worker.queue import _active_local_tasks
    _active_local_tasks[777] = task

    with patch("app.worker.queue.get_redis_client", new_callable=AsyncMock, return_value=mock_redis):
        with patch("app.worker.queue._redis_healthy", True):
            cancelled = await cancel_analysis_job(session_id=777)
            assert cancelled is True
            await asyncio.sleep(0.01)
            assert task.cancelled()

            mock_redis.set.assert_called_once_with(f"{REDIS_CANCEL_KEY_PREFIX}777", "1", ex=600)

            # Test is_job_cancelled check
            is_canc = await is_job_cancelled(session_id=777)
            assert is_canc is True

            # Test clear flag
            await clear_cancellation_flag(session_id=777)
            mock_redis.delete.assert_called_once_with(f"{REDIS_CANCEL_KEY_PREFIX}777")


@pytest.mark.asyncio
async def test_worker_process_job_skips_cancelled_job():
    """Verify that the standalone worker detects cancelled jobs and resets session to UPLOADED."""
    semaphore = asyncio.Semaphore(1)
    payload = {"session_id": 555, "user_id": 3, "job_id": "test_555"}

    with patch("app.worker.eeg_worker.is_job_cancelled", new_callable=AsyncMock, return_value=True):
        with patch("app.worker.eeg_worker.clear_cancellation_flag", new_callable=AsyncMock):
            with patch("app.worker.eeg_worker.run_background_session_analysis", new_callable=AsyncMock) as mock_run:
                with patch("app.worker.eeg_worker.SessionLocal") as mock_db_maker:
                    mock_session_obj = AsyncMock()
                    mock_session_obj.status = EegSessionStatus.QUEUED.value
                    mock_db = AsyncMock()
                    mock_db_maker.return_value.__aenter__.return_value = mock_db

                    with patch("app.worker.eeg_worker.get_session", new_callable=AsyncMock, return_value=mock_session_obj):
                        await process_job(payload, semaphore)
                        # Analysis should NOT have run
                        mock_run.assert_not_called()
                        # Session should be reset to UPLOADED
                        assert mock_session_obj.status == EegSessionStatus.UPLOADED.value
                        mock_db.commit.assert_called_once()
