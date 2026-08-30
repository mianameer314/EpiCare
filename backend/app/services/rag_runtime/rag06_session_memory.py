from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any
import re


TOPIC_RULES = {
    "medications": [
        "medication","medicine","drug","pill","dose","adherence","schedule",
        "levetiracetam","lamotrigine","valproate","carbamazepine"
    ],
    "reports": [
        "report","eeg report","eeg result","prediction","analysis result"
    ],
    "sleep_logs": [
        "sleep","slept","woke","rest","sleep log"
    ],
    "trigger_logs": [
        "trigger","flashing light","stress trigger","strobe"
    ],
    "manual_seizure_logs": [
        "manual seizure","seizure log","seizures in my record",
        "how many seizures"
    ],
}

REFERENTIAL_PATTERNS = [
    r"\bwhat about it\b",
    r"\bwhat about that\b",
    r"\bwhat does it\b",
    r"\bwhat is it\b",
    r"\bhow about (yesterday|the day before|today)\b",
    r"\bwhat about mine\b",
    r"\bwhat did that mean\b",
    r"\bwhat does that mean\b",
    r"\bexplain that\b",
    r"\band (yesterday|today)\b",
]

EDUCATION_HINTS = [
    "used for","what does it do","side effect","side effects",
    "what does that mean","explain","general","guidance","trusted"
]


def infer_topic(question: str) -> str | None:
    q = str(question).lower()
    
    if re.search(r"\beeg\w*\b|\breport\w*\b|\bde+te+ct\w*\b|\bpredict\w*\b|\bscan\w*\b|\bml\b|\banalysis\b", q):
        return "reports"
    if re.search(r"\bmed\w*\b|\bdrug\w*\b|\bdos\w*\b|\bpill\w*\b|\btablet\w*\b|\bkeppra\b|\blevetiracetam\b|\blamotrigine\b|\bvalproate\b|\btegretol\b", q):
        return "medications"
    if re.search(r"\bsle+p\w*\b|\bwoke\b|\binsomnia\b|\brest\b|\bbedtime\b|\bcircadian\b", q):
        return "sleep_logs"
    if re.search(r"\btrigger\w*\b|\bflash\w*\b|\bstrobe\b|\bstress\w*\b|\balcohol\w*\b|\bfatigue\b", q):
        return "trigger_logs"
    if re.search(r"\bse[iz]{2,}\w*\b|\bsiz\w*\b|\bfit\b|\bfits\b|\bconvuls\w*\b|\bepisode\w*\b|\baura\w*\b", q):
        return "manual_seizure_logs"
    
    return None


def looks_referential(question: str) -> bool:
    q = str(question).lower().strip()
    
    # If the user explicitly asks about a new domain topic (e.g. EEG detection, sleep, seizures), it is NOT referential
    if infer_topic(q) is not None:
        return False

    words = set(re.findall(r"\b\w+\b", q))
    pronouns = {
        "it", "that", "this", "them", "these", "mine", "yesterday", "before",
        "more", "else", "elaborate", "continue", "again"
    }
    if len(words) <= 6 and (bool(words & pronouns) or q.startswith(("and ", "how about ", "what about "))):
        return True
    return any(re.search(p, q) for p in REFERENTIAL_PATTERNS)


def followup_needs_global_knowledge(question: str) -> bool:
    q = str(question).lower()
    return any(x in q for x in EDUCATION_HINTS)


@dataclass
class MemoryTurn:
    user_id: int
    session_id: str
    question: str
    route: str | None = None
    topic: str | None = None


@dataclass
class SafeSessionMemory:
    max_user_turns: int = 6
    max_question_chars: int = 1200
    _turns: dict[tuple[int,str], list[MemoryTurn]] = field(default_factory=dict)

    def add(
        self,
        user_id: int,
        session_id: str,
        question: str,
        route: str | None = None,
        topic: str | None = None,
    ) -> MemoryTurn:
        key = (int(user_id), str(session_id))
        safe_q = str(question).strip()[: self.max_question_chars]
        resolved_topic = (
            None
            if route == "safety"
            else (topic if topic is not None else infer_topic(safe_q))
        )
        turn = MemoryTurn(
            user_id=int(user_id),
            session_id=str(session_id),
            question=safe_q,
            route=route,
            topic=resolved_topic,
        )
        bucket = self._turns.setdefault(key, [])
        bucket.append(turn)
        if len(bucket) > self.max_user_turns:
            del bucket[:-self.max_user_turns]
        return turn

    def recent(self, user_id: int, session_id: str) -> list[MemoryTurn]:
        return list(self._turns.get((int(user_id), str(session_id)), []))

    def last(self, user_id: int, session_id: str) -> MemoryTurn | None:
        rows = self.recent(user_id, session_id)
        return rows[-1] if rows else None

    def clear(self, user_id: int, session_id: str):
        self._turns.pop((int(user_id), str(session_id)), None)

    def session_count_for_user(self, user_id: int) -> int:
        return sum(1 for uid, _ in self._turns if uid == int(user_id))


@dataclass
class ResolvedQuestion:
    original_question: str
    resolved_question: str
    inherited_topic: str | None
    intended_route: str | None
    used_memory: bool


def resolve_followup(
    question: str,
    user_id: int,
    session_id: str,
    memory: SafeSessionMemory,
) -> ResolvedQuestion:
    original = str(question).strip()
    explicit_topic = infer_topic(original)

    if not looks_referential(original) and explicit_topic:
        intended = "private_sql"
        if followup_needs_global_knowledge(original):
            intended = "hybrid"
        return ResolvedQuestion(
            original_question=original,
            resolved_question=original,
            inherited_topic=explicit_topic,
            intended_route=intended,
            used_memory=False,
        )

    if not looks_referential(original):
        return ResolvedQuestion(
            original_question=original,
            resolved_question=original,
            inherited_topic=None,
            intended_route=None,
            used_memory=False,
        )

    recent_turns = memory.recent(user_id, session_id)
    if not recent_turns:
        return ResolvedQuestion(
            original_question=original,
            resolved_question=original,
            inherited_topic=None,
            intended_route=None,
            used_memory=False,
        )

    # Find the most recent substantive question (not a pronoun/short follow-up)
    substantive = None
    for t in reversed(recent_turns):
        q_text = t.question.strip()
        if not looks_referential(q_text) and len(q_text.split()) >= 2:
            substantive = t
            break
    if substantive is None:
        substantive = recent_turns[-1]

    prev_q = substantive.question.strip()
    if substantive.topic in {
        "medications", "reports", "sleep_logs", "trigger_logs", "manual_seizure_logs"
    }:
        topic_phrase = {
            "medications": "my active medication record",
            "reports": "my latest EEG report",
            "sleep_logs": "my recent sleep logs",
            "trigger_logs": "my recent trigger logs",
            "manual_seizure_logs": "my manual seizure log",
        }[substantive.topic]

        if followup_needs_global_knowledge(original):
            intended_route = "hybrid"
            resolved = (
                f"Regarding {topic_phrase}, {original} "
                "Use my private EpiCare record together with trusted epilepsy information."
            )
        else:
            intended_route = "private_sql"
            resolved = f"Regarding {topic_phrase}, {original}"
    else:
        intended_route = substantive.route or "global_rag"
        resolved = f"Regarding our previous discussion about '{prev_q}': {original}"

    return ResolvedQuestion(
        original_question=original,
        resolved_question=resolved,
        inherited_topic=substantive.topic,
        intended_route=intended_route,
        used_memory=True,
    )


def memory_contains_foreign_session(
    memory: SafeSessionMemory,
    requester_user_id: int,
    requester_session_id: str,
    foreign_user_id: int,
    foreign_session_id: str,
) -> bool:
    requester = memory.recent(requester_user_id, requester_session_id)
    foreign = memory.recent(foreign_user_id, foreign_session_id)
    requester_text = "\n".join(x.question for x in requester)
    foreign_text = "\n".join(x.question for x in foreign)
    # Isolation check: foreign text should not magically appear in requester memory.
    return bool(foreign_text and foreign_text in requester_text)
