"""
Chat Session Pagination and Chronological Ordering Tests (Finding 9)
"""
import asyncio
from datetime import datetime, timezone, timedelta
from sqlalchemy import select

from app.models.chat import ChatSession, ChatMessage
from app.models.user import User
from app.db.session import TestSessionLocal


def test_chat_session_messages_bounded_and_chronological(client, auth_headers):
    headers = auth_headers("chat_pagination_user@example.com")
    
    # 1. Create a session
    sess_res = client.post("/api/v1/chat/sessions", json={"title": "Test Bounded Session"}, headers=headers)
    assert sess_res.status_code == 201, sess_res.text
    session_id = sess_res.json()["id"]

    async def _populate_messages():
        async with TestSessionLocal() as session:
            user = (await session.execute(select(User).where(User.email == "chat_pagination_user@example.com"))).scalar_one()
            now = datetime.now(timezone.utc)
            for i in range(10):
                msg = ChatMessage(
                    session_id=session_id,
                    user_id=user.id,
                    role="user" if i % 2 == 0 else "assistant",
                    content=f"Message {i}",
                    created_at=now + timedelta(minutes=i)
                )
                session.add(msg)
            await session.commit()

    asyncio.run(_populate_messages())
    
    # 2. Query with limit 5 (should return the latest 5: messages 5..9 in chronological order)
    res = client.get(f"/api/v1/chat/sessions/{session_id}/messages?limit=5", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()
    assert len(data) == 5
    assert data[0]["content"] == "Message 5"
    assert data[4]["content"] == "Message 9"
    
    # 3. Query with cursor before_id of message 5 (should return messages 0..4 in chronological order)
    cursor_id = data[0]["id"]
    res_older = client.get(f"/api/v1/chat/sessions/{session_id}/messages?limit=5&before_id={cursor_id}", headers=headers)
    assert res_older.status_code == 200, res_older.text
    data_older = res_older.json()
    assert len(data_older) == 5
    assert data_older[0]["content"] == "Message 0"
    assert data_older[4]["content"] == "Message 4"
