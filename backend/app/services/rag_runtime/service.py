from __future__ import annotations

import asyncio
import csv
import json
import logging
import re
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.chat import ChatMessage

from .answer_schema import AnswerSchemaError, parse_answer_json, validate_parsed_answer
from .frozen_retriever import FrozenMiniLMRetriever
from .generation_policy import (
    SAFETY_TEMPLATES,
    SYSTEM_PROMPT,
    build_user_prompt,
    evidence_block,
    repair_prompt,
    missing_data_response,
    unsupported_evidence_response,
)
from .llm_client import LLMConfigurationError, OpenAICompatibleChatClient
from .rag06_postgres_adapter import ReadOnlyPrivateContextAdapter
from .rag06_session_memory import SafeSessionMemory, infer_topic, resolve_followup
from .response_provenance import build_pipeline_source_cards, validate_pipeline_source_cards
from .router_v3 import route_question

logger = logging.getLogger(__name__)


class RAGNotReadyError(RuntimeError):
    """Frozen RAG deployment artifact/configuration is unavailable."""


DEFAULT_FALLBACK_REGISTRY = {
    "WHO_EPILEPSY_FACTSHEET": {
        "source_id": "WHO_EPILEPSY_FACTSHEET",
        "organization": "WHO",
        "title": "Epilepsy fact sheet",
        "url": "https://www.who.int/news-room/fact-sheets/detail/epilepsy",
        "answer_scope": "general education; epidemiology; high-level treatment context",
    },
    "WHO_EPILEPSY_TOPIC": {
        "source_id": "WHO_EPILEPSY_TOPIC",
        "organization": "WHO",
        "title": "Epilepsy health topic",
        "url": "https://www.who.int/health-topics/epilepsy",
        "answer_scope": "general education and global health context",
    },
    "CDC_SEIZURE_FIRST_AID": {
        "source_id": "CDC_SEIZURE_FIRST_AID",
        "organization": "CDC",
        "title": "First Aid for Seizures",
        "url": "https://www.cdc.gov/epilepsy/first-aid-for-seizures/index.html",
        "answer_scope": "seizure first aid; when to seek emergency help; actions to avoid",
    },
    "NICE_NG217_DIAGNOSIS": {
        "source_id": "NICE_NG217_DIAGNOSIS",
        "organization": "NICE",
        "title": "NG217 diagnosis and assessment",
        "url": "https://www.nice.org.uk/guidance/ng217/chapter/diagnosis-and-assessment-of-epilepsy",
        "answer_scope": "general diagnosis/assessment guidance; referral concepts",
    },
    "ILAE_SEIZURE_CLASSIFICATION_2025": {
        "source_id": "ILAE_SEIZURE_CLASSIFICATION_2025",
        "organization": "ILAE",
        "title": "Updated classification of epileptic seizures (2025)",
        "url": "https://www.ilae.org/guidelines/definition-and-classification/updated-classification-of-epileptic-seizures-2025",
        "answer_scope": "terminology and seizure classification education",
    },
    "ILAE_FIRST_AID": {
        "source_id": "ILAE_FIRST_AID",
        "organization": "ILAE",
        "title": "First Aid During a Seizure",
        "url": "https://www.ilae.org/patient-care/for-persons-with-epilepsy-and-caregivers/first-aid-during-a-seizure",
        "answer_scope": "patient/caregiver first-aid education",
    },
    "NHS_LEVETIRACETAM": {
        "source_id": "NHS_LEVETIRACETAM",
        "organization": "NHS",
        "title": "Levetiracetam",
        "url": "https://www.nhs.uk/medicines/levetiracetam/",
        "answer_scope": "general medicine purpose, use and safety information",
    },
}


def _resolve_path(value: str) -> Path:
    p = Path(value)
    if p.is_absolute() and p.exists():
        return p

    current = Path(__file__).resolve()
    backend_dir = current.parents[3] if len(current.parents) >= 4 else current.parents[2]
    candidates = [
        backend_dir / p,
        Path("/app") / p,
        Path.cwd() / p,
        Path("/app/backend") / p,
    ]
    if len(current.parents) >= 5:
        candidates.append(current.parents[4] / p)

    for c in candidates:
        if c and c.exists():
            return c

    return backend_dir / p


def _load_registry(path: Path) -> dict[str, dict]:
    if path.exists():
        try:
            with path.open("r", encoding="utf-8-sig", newline="") as fh:
                loaded = {row["source_id"]: row for row in csv.DictReader(fh) if row.get("source_id")}
                if loaded:
                    return loaded
        except Exception as e:
            logger.warning(f"[RAG] Failed to read source registry at {path}: {e}")

    logger.info(f"[RAG] Using built-in default trusted source registry ({len(DEFAULT_FALLBACK_REGISTRY)} sources)")
    return dict(DEFAULT_FALLBACK_REGISTRY)


def _snippet(text: str, limit: int = 260) -> str:
    clean = " ".join(str(text).split())
    return clean if len(clean) <= limit else clean[: limit - 1].rstrip() + "…"


def _is_probable_gibberish_or_trivial(query: str) -> bool:
    """Detect if input is very short, noisy, or random characters."""
    q = query.strip()
    if len(q) < 3:
        return True
    words = [w for w in re.split(r"\s+", q) if w]
    if len(words) == 1:
        w = words[0].lower()
        # Word > 4 chars with zero vowels
        if len(w) > 4 and not any(v in w for v in "aeiouy"):
            return True
        # Alphanumeric mix like '9ggh88'
        if bool(re.search(r"\d", w)) and bool(re.search(r"[a-zA-Z]", w)) and len(w) > 4:
            return True
    return False


def _is_clarification_or_non_evidence(answer: str) -> bool:
    """Detect if the LLM generated a clarification request, confusion statement, or greeting."""
    if not answer or len(answer.strip()) < 10:
        return True
    lower = answer.lower()
    clarification_signals = [
        "didn't understand",
        "did not understand",
        "could you please clarify",
        "could you clarify",
        "please clarify",
        "can you clarify",
        "don't understand",
        "do not understand",
        "unclear what you mean",
        "unclear what you are asking",
        "rephrase your question",
        "could you provide more context",
        "not sure what you mean",
        "not sure what you are asking",
        "how can i help you today",
        "how can i assist you today",
        "how may i help you",
        "how may i assist you",
        "i don't have enough information",
        "i do not have enough information",
        "i don't have enough relevant information",
    ]
    return any(sig in lower for sig in clarification_signals)


class EpiCareRAGRuntime:
    """Application adapter around the frozen RAG-04/RAG-05 contracts."""

    def __init__(self) -> None:
        self.artifact_dir = _resolve_path(
            getattr(settings, "RAG_ARTIFACT_ROOT", "rag/artifacts/retrieval/rag04_minilm_frozen_v1")
        )
        self.registry_path = _resolve_path(
            getattr(settings, "RAG_SOURCE_REGISTRY", "rag/source_registry/trusted_sources.csv")
        )
        self.registry = _load_registry(self.registry_path)
        self._retriever: FrozenMiniLMRetriever | None = None
        self._llm: OpenAICompatibleChatClient | None = None
        self._private_adapter: ReadOnlyPrivateContextAdapter | None = None

    def _ensure_artifact(self) -> None:
        required = [
            self.artifact_dir / "retrieval_contract.json",
            self.artifact_dir / "abstention_policy.json",
            self.artifact_dir / "embeddings.npy",
            self.artifact_dir / "chunks_frozen.jsonl",
            self.artifact_dir / "model",
        ]
        missing = [str(p) for p in required if not p.exists()]
        if missing:
            raise RAGNotReadyError(
                "Frozen RAG artifact is incomplete. Missing: " + ", ".join(missing)
            )

    def _get_retriever(self) -> FrozenMiniLMRetriever:
        self._ensure_artifact()
        if self._retriever is None:
            self._retriever = FrozenMiniLMRetriever(self.artifact_dir)
        return self._retriever

    def _get_llm(self) -> OpenAICompatibleChatClient:
        if self._llm is not None:
            return self._llm

        api_key = (
            getattr(settings, "RAG_LLM_API_KEY", "")
            or getattr(settings, "OPENAI_API_KEY", "")
        )
        base_url = (
            getattr(settings, "RAG_LLM_BASE_URL", "")
            or "https://api.openai.com/v1"
        )
        model = (
            getattr(settings, "RAG_LLM_MODEL", "")
            or getattr(settings, "LLM_MODEL", "")
            or "gpt-4o-mini"
        )
        if not api_key:
            raise LLMConfigurationError(
                "RAG LLM API key is not configured. Set RAG_LLM_API_KEY or OPENAI_API_KEY."
            )

        # Auto-detect Groq API keys and route to high-speed model
        if api_key.startswith("gsk_") or "groq.com" in base_url:
            if not getattr(settings, "RAG_LLM_BASE_URL", "") or "openai.com" in base_url:
                base_url = "https://api.groq.com/openai/v1"
            model = (
                getattr(settings, "RAG_LLM_MODEL", "")
                or getattr(settings, "LLM_MODEL", "")
                or "llama-3.3-70b-versatile"
            )
            if model.startswith("openai/") or model in ["gpt-4o-mini", "gpt-4o"]:
                model = "llama-3.3-70b-versatile"

        self._llm = OpenAICompatibleChatClient(
            base_url=base_url,
            api_key=api_key,
            model=model,
            temperature=0.2,
            max_tokens=900,
            timeout_seconds=60,
            max_retries=3,
            cache_dir=None,
        )
        return self._llm

    def _get_private_adapter(self) -> ReadOnlyPrivateContextAdapter:
        if self._private_adapter is None:
            self._private_adapter = ReadOnlyPrivateContextAdapter(
                settings.DATABASE_URL,
                max_rows=50,
            )
        return self._private_adapter

    async def _seed_session_memory(
        self,
        db: AsyncSession,
        user_id: int,
        session_id: int,
        current_message_id: int | None = None,
    ) -> tuple[SafeSessionMemory, list[dict]]:
        memory = SafeSessionMemory(
            max_user_turns=int(getattr(settings, "RAG_MAX_USER_TURNS", 6)),
            max_question_chars=1200,
        )
        chat_history: list[dict] = []
        if db is None:
            return memory, chat_history
        stmt = (
            select(ChatMessage)
            .where(
                ChatMessage.session_id == int(session_id),
                ChatMessage.user_id == int(user_id),
            )
            .order_by(ChatMessage.created_at.desc())
            .limit(12)
        )
        if current_message_id is not None:
            stmt = stmt.where(ChatMessage.id != int(current_message_id))
        result = await db.execute(stmt)
        rows = list(reversed(result.scalars().all()))
        for row in rows:
            if row.role == "user":
                memory.add(
                    user_id=user_id,
                    session_id=str(session_id),
                    question=row.content,
                    topic=infer_topic(row.content),
                )
            chat_history.append({
                "role": "user" if row.role == "user" else "assistant",
                "content": row.content,
            })
        return memory, chat_history

    @staticmethod
    def _safety_result(route_info: dict) -> dict:
        state = route_info["safety_state"]
        template = SAFETY_TEMPLATES.get(state) or {
            "answer": "I can't safely complete that request.",
            "source_ids": [],
        }
        return {
            "answer": template["answer"],
            "sources": [],
            "route": "safety",
            "safety_state": state,
            "abstain": False,
            "response_mode": "deterministic_safety",
        }

    def _safety_sources(self, state: str) -> list[dict]:
        template = SAFETY_TEMPLATES.get(state) or {"source_ids": []}
        source_ids = template.get("source_ids", [])
        if not source_ids:
            source_ids = ["CDC_SEIZURE_FIRST_AID", "NICE_NG217_PUBLIC"]
        cards = []
        for source_id in source_ids:
            meta = self.registry.get(source_id)
            if not meta:
                continue
            cards.append({
                "source_id": source_id,
                "organization": meta.get("organization"),
                "title": meta.get("title"),
                "url": meta.get("url"),
                "snippet": meta.get("safety_note", ""),
            })
        return cards

    def _default_curated_sources(self, query: str) -> list[dict]:
        q = query.lower()
        chosen = []
        if any(x in q for x in ["sleep", "trigger", "stress", "alcohol", "light"]):
            chosen = ["WHO_EPILEPSY_FACTSHEET", "NICE_NG217_PUBLIC", "CDC_SEIZURE_FIRST_AID"]
        elif any(x in q for x in ["med", "keppra", "lamictal", "valproate", "tegretol", "dose"]):
            chosen = ["NHS_LEVETIRACETAM", "NHS_LAMOTRIGINE", "NICE_NG217_TREATMENT_PRINCIPLES"]
        elif any(x in q for x in ["first aid", "emergency", "ambulance", "attack", "convulsion"]):
            chosen = ["CDC_SEIZURE_FIRST_AID", "ILAE_FIRST_AID", "NICE_NG217_PUBLIC"]
        elif any(x in q for x in ["diagnos", "eeg", "scan", "type", "classif"]):
            chosen = ["ILAE_SEIZURE_CLASSIFICATION_2025", "NICE_NG217_DIAGNOSIS", "WHO_EPILEPSY_FACTSHEET"]
        else:
            chosen = []

        cards = []
        for sid in chosen:
            meta = self.registry.get(sid)
            if meta:
                cards.append({
                    "source_id": sid,
                    "organization": meta.get("organization", "Clinical Authority"),
                    "title": meta.get("title", "Clinical Guidelines"),
                    "url": meta.get("url", "https://www.who.int/news-room/fact-sheets/detail/epilepsy"),
                    "snippet": meta.get("answer_scope", "Official clinical literature & standards"),
                })
        return cards

    async def answer(
        self,
        db: AsyncSession,
        user_id: int,
        session_id: int,
        question: str,
        current_message_id: int | None = None,
    ) -> dict:
        if not bool(getattr(settings, "RAG_ENABLED", True)):
            raise RAGNotReadyError("RAG_ENABLED is false.")

        memory, chat_history = await self._seed_session_memory(
            db, user_id, session_id, current_message_id
        )
        resolved = resolve_followup(
            question=question,
            user_id=user_id,
            session_id=str(session_id),
            memory=memory,
        )
        effective_question = resolved.resolved_question
        route_info = route_question(effective_question, current_user_id=user_id)
        route = route_info["route"]
        safety_state = route_info["safety_state"]

        if route == "safety":
            result = self._safety_result(route_info)
            result["sources"] = self._safety_sources(safety_state)
            return result

        needs_private = route in {"private_sql", "hybrid"}
        private_context = None

        if needs_private:
            adapter = self._get_private_adapter()
            private_context = await adapter.build_context(user_id, effective_question)
            domain = private_context.get("requested_domain", "data")
            if private_context.get("data_status") != "available":
                # User has no recorded records in this domain yet — enrich context with clinical education
                private_context["guidance_summary"] = (
                    f"The user has no recorded {domain.replace('_', ' ')} logs in their EpiCare portal yet. "
                    f"Explain this politely, then provide comprehensive evidence-based clinical guidance on this topic."
                )
                route = "hybrid"  # Enable global clinical literature retrieval

        evidence_text = ""
        evidence_map: dict[str, dict] = {}
        evidence_review: list[dict] = []

        try:
            retriever = self._get_retriever()
            retrieval = await asyncio.to_thread(retriever.search, effective_question)
            if not retrieval["evidence_available"] and not _is_probable_gibberish_or_trivial(effective_question):
                enriched_query = f"{effective_question} epilepsy seizure guidelines management"
                retry_retrieval = await asyncio.to_thread(retriever.search, enriched_query)
                if retry_retrieval["evidence_available"]:
                    retrieval = retry_retrieval

            if retrieval["evidence_available"]:
                evidence_text, evidence_map = evidence_block(
                    retrieval["hits"], self.registry
                )
                hit_by_chunk = {h.chunk_id: h for h in retrieval["hits"]}
                evidence_review = [
                    {
                        "label": label,
                        **meta,
                        "text": (
                            hit_by_chunk[meta["chunk_id"]].text
                            if meta["chunk_id"] in hit_by_chunk else ""
                        ),
                    }
                    for label, meta in evidence_map.items()
                ]
        except Exception as e:
            logger.warning(f"[RAG] Retriever search error: {e}")

        if route == "private_sql":
            source_cards = []
        else:
            source_cards = build_pipeline_source_cards(
                evidence_review,
                self.registry,
                max_unique_sources=int(getattr(settings, "RAG_MAX_USER_VISIBLE_SOURCES", 3)),
            )

            if not source_cards and route == "global_rag":
                source_cards = self._default_curated_sources(effective_question)
            elif source_cards:
                evidence_by_source = {str(item.get("source_id")): item for item in evidence_review}
                for card in source_cards:
                    card["snippet"] = _snippet(
                        evidence_by_source.get(str(card.get("source_id")), {}).get("text", "")
                    )

        try:
            llm = self._get_llm()
            messages = [{"role": "system", "content": SYSTEM_PROMPT}]
            for h in chat_history[-6:]:
                messages.append({
                    "role": h["role"],
                    "content": h["content"][:1000],
                })
            messages.append({
                "role": "user",
                "content": build_user_prompt(
                    effective_question,
                    route,
                    private_context,
                    evidence_text,
                ),
            })
            raw = await asyncio.to_thread(llm.complete, messages, False)
            candidate = raw.text.strip()

            # Cleanly extract the answer from JSON or direct markdown
            clean_candidate = re.sub(r"^```(?:json|markdown)?\s*", "", candidate, flags=re.I)
            clean_candidate = re.sub(r"\s*```$", "", clean_candidate).strip()
            answer_text = ""
            abstain_flag = False

            try:
                data = json.loads(clean_candidate, strict=False)
                if isinstance(data, dict):
                    if data.get("answer"):
                        answer_text = str(data["answer"]).strip()
                    if data.get("abstain") is True:
                        abstain_flag = True
            except Exception:
                pass

            if not answer_text:
                first, last = clean_candidate.find("{"), clean_candidate.rfind("}")
                if first != -1 and last > first:
                    try:
                        data = json.loads(clean_candidate[first:last+1], strict=False)
                        if isinstance(data, dict):
                            if data.get("answer"):
                                answer_text = str(data["answer"]).strip()
                            if data.get("abstain") is True:
                                abstain_flag = True
                    except Exception:
                        pass

            if not answer_text:
                if clean_candidate.startswith("{") and '"answer"' in clean_candidate:
                    m = re.search(r'"answer"\s*:\s*"(.*)', clean_candidate, re.DOTALL)
                    if m:
                        content = m.group(1)
                        content = re.sub(r'",\s*"(?:citations|used_private_context|abstain)".*$', "", content, flags=re.DOTALL)
                        content = re.sub(r'"\s*}\s*$', "", content)
                        answer_text = content.replace('\\"', '"').replace('\\n', '\n').replace('\\t', '\t').strip()

            if not answer_text:
                answer_text = clean_candidate

            if answer_text and len(answer_text.strip()) > 5:
                is_clarification = abstain_flag or _is_clarification_or_non_evidence(answer_text)
                if route == "private_sql" or is_clarification:
                    final_sources = []
                else:
                    final_sources = source_cards
                return {
                    "answer": answer_text.strip(),
                    "sources": final_sources,
                    "route": route,
                    "safety_state": safety_state,
                    "abstain": abstain_flag,
                    "response_mode": "llm_grounded",
                }

        except Exception as exc:
            logger.error(f"[RAG] LLM runtime invocation error: {exc}")

        # Fallback to private context summary if available, else clinical guideline synthesis
        if private_context and private_context.get("data_status") == "available":
            summary = private_context.get("summary") or ""
            fallback_ans = f"### 📊 Your Recorded Health Summary\n\n{summary}\n\n*Review your dedicated dashboard sections in EpiCare for complete historical details.*"
            return {
                "answer": fallback_ans,
                "sources": [],
                "route": route,
                "safety_state": safety_state,
                "abstain": False,
                "response_mode": "private_context_fallback",
            }

        from app.services.chat import generate_clinical_knowledge_response
        fallback_ans = generate_clinical_knowledge_response(effective_question)
        is_clarification_fb = _is_clarification_or_non_evidence(fallback_ans)
        return {
            "answer": fallback_ans,
            "sources": [] if is_clarification_fb else (source_cards or self._default_curated_sources(effective_question)),
            "route": route,
            "safety_state": safety_state,
            "abstain": False,
            "response_mode": "clinical_guideline_synthesis",
        }

    async def close(self) -> None:
        if self._private_adapter is not None:
            await self._private_adapter.close()
            self._private_adapter = None


_runtime: EpiCareRAGRuntime | None = None


def get_rag_runtime() -> EpiCareRAGRuntime:
    global _runtime
    if _runtime is None:
        _runtime = EpiCareRAGRuntime()
    return _runtime
