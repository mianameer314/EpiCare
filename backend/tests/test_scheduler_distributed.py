"""
Tests for Finding 5: Distributed PostgreSQL Advisory Locking and Deduplication for Schedulers.
"""
import pytest
from datetime import datetime, time, timezone
from unittest.mock import AsyncMock, patch
from sqlalchemy import text

from app.scheduler.core import (
    run_with_advisory_lock,
    _execute_medication_reminders,
    _dispatched_reminders_cache,
)
from app.models.medication import Medication, MedicationSchedule


@pytest.mark.asyncio
async def test_run_with_advisory_lock_success(db):
    """Verify that a single job execution successfully runs with an advisory lock."""
    executed = False

    async def sample_job(session):
        nonlocal executed
        executed = True

    result = await run_with_advisory_lock(db, 999901, "test_job_1", sample_job)
    assert result is True
    assert executed is True


@pytest.mark.asyncio
async def test_run_with_advisory_lock_skips_when_held(db):
    """Verify that if another process/session holds the advisory lock, the job is skipped."""
    executed = False

    async def mock_try_lock(stmt, params=None):
        class FakeResult:
            def scalar(self):
                return False
        return FakeResult()

    # Simulate advisory lock returning False (lock held by replica 2)
    with patch.object(db, "execute", side_effect=mock_try_lock):
        async def job(session):
            nonlocal executed
            executed = True

        result = await run_with_advisory_lock(db, 999902, "test_job_2", job)
        assert result is False
        assert executed is False


@pytest.mark.asyncio
async def test_medication_reminder_deduplication(db):
    """Verify that multiple reminder evaluations within the same minute deduplicate delivery."""
    _dispatched_reminders_cache.clear()

    now = datetime.now(timezone.utc)
    current_time = now.time().replace(second=0, microsecond=0)
    current_day = now.strftime("%A").upper()

    class FakeUser:
        id = 42
        email = "patient@example.com"
        fcm_token = None
        phone_number = None

    class FakeMedication:
        id = 101
        user_id = 42
        name = "Levetiracetam"
        dosage = "500mg"
        is_active = True

    class FakeSchedule:
        id = 202
        medication_id = 101
        scheduled_time = current_time
        days_of_week = current_day
        reminder_enabled = True

    fake_rows = [(FakeSchedule(), FakeMedication(), FakeUser())]

    class FakeQueryResult:
        def all(self):
            return fake_rows

    with patch.object(db, "execute", new_callable=AsyncMock) as mock_exec:
        mock_exec.return_value = FakeQueryResult()

        with patch("app.services.notification.dispatch_notification", new_callable=AsyncMock) as mock_dispatch:
            # First execution: should dispatch notification
            await _execute_medication_reminders(db)
            assert mock_dispatch.call_count == 1

            # Second execution in the same minute: must be deduplicated and NOT dispatched again
            await _execute_medication_reminders(db)
            assert mock_dispatch.call_count == 1
