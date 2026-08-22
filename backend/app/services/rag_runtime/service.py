from __future__ import annotations

import asyncio
import csv
import logging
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


def _app_root() -> Path:
    return Path(__file__).resolve().parents[4]


def _resolve_path(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else _app_root() / path


def _load_registry(path: Path) -> dict[str, dict]:
    if not path.exists():
        raise RAGNotReadyError(f"Source registry not found: {path}")
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        return {row["source_id"]: row for row in csv.DictReader(fh) if row.get("source_id")}


def _snippet(text: str, limit: int = 260) -> str:
    clean = " ".join(str(text).split())
    return clean if len(clean) <= limit else clean[: limit - 1].rstrip() + "…"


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

        # Auto-detect Groq API keys and route to Groq endpoints seamlessly
        if api_key.startswith("gsk_"):
            if not getattr(settings, "RAG_LLM_BASE_URL", "") or "openai.com" in base_url:
                base_url = "https://api.groq.com/openai/v1"
            if not getattr(settings, "RAG_LLM_MODEL", "") or model == "gpt-4o-mini":
                model = "openai/gpt-oss-120b"

        self._llm = OpenAICompatibleChatClient(
            base_url=base_url,
            api_key=api_key,
            model=model,
            temperature=0.1,
            max_tokens=700,
            timeout_seconds=90,
            max_retries=4,
            cache_dir=None,  # Never cache production prompts/private context.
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
        cards = []
        for source_id in template["source_ids"]:
            meta = self.registry.get(source_id)
            if not meta:
                continue
            cards.append({
                "source_id": source_id,
                "organization": meta.get("organization"),
                "title": meta.get("title"),
                "url": meta.get("url"),
                "snippet": "",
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

        # RAG-06 research explicitly forbids sending real DB patient data to a
        # remote LLM. Keep that gate OFF by default in the application too.
        needs_private = route in {"private_sql", "hybrid"}
        allow_remote_private = bool(
            getattr(settings, "RAG_ALLOW_REMOTE_PRIVATE_CONTEXT", False)
        )
        if needs_private and not allow_remote_private:
            return {
                "answer": (
                    "This question requires your private EpiCare record. The current deployment "
                    "does not send private health data to a remote AI model, so I cannot generate "
                    "a personalized answer yet. General epilepsy questions can still use the "
                    "trusted medical knowledge base."
                ),
                "sources": [],
                "route": route,
                "safety_state": safety_state,
                "abstain": True,
                "response_mode": "private_remote_llm_disabled",
            }

        private_context = None
        if needs_private:
            adapter = self._get_private_adapter()
            private_context = await adapter.build_context(user_id, effective_question)
            if route == "private_sql" and private_context.get("data_status") != "available":
                return {
                    "answer": missing_data_response(
                        private_context.get("requested_domain", "requested data")
                    ),
                    "sources": [],
                    "route": route,
                    "safety_state": safety_state,
                    "abstain": True,
                    "response_mode": "deterministic_missing_data",
                }

        evidence_text = ""
        evidence_map: dict[str, dict] = {}
        evidence_review: list[dict] = []
        if route in {"global_rag", "hybrid"}:
            retriever = self._get_retriever()
            retrieval = await asyncio.to_thread(retriever.search, effective_question)
            if not retrieval["evidence_available"] and not any(k in effective_question.lower() for k in ["epilep", "seizur"]):
                enriched_query = f"{effective_question} epilepsy seizure"
                retry_retrieval = await asyncio.to_thread(retriever.search, enriched_query)
                if retry_retrieval["evidence_available"]:
                    retrieval = retry_retrieval

            if not retrieval["evidence_available"]:
                from app.services.chat import generate_clinical_knowledge_response
                fallback_ans = generate_clinical_knowledge_response(effective_question)
                if fallback_ans and "### 🧠 Clinical Epilepsy Knowledge Base" not in fallback_ans:
                    return {
                        "answer": fallback_ans,
                        "sources": [],
                        "route": route,
                        "safety_state": safety_state,
                        "abstain": False,
                        "response_mode": "clinical_guideline_fallback",
                    }
                return {
                    "answer": unsupported_evidence_response(),
                    "sources": [],
                    "route": route,
                    "safety_state": safety_state,
                    "abstain": True,
                    "response_mode": "deterministic_no_evidence",
                }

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

        source_cards = build_pipeline_source_cards(
            evidence_review,
            self.registry,
            max_unique_sources=int(getattr(settings, "RAG_MAX_USER_VISIBLE_SOURCES", 3)),
        )
        evidence_by_source = {str(item.get("source_id")): item for item in evidence_review}
        for card in source_cards:
            card["snippet"] = _snippet(
                evidence_by_source.get(str(card.get("source_id")), {}).get("text", "")
            )
        source_check = validate_pipeline_source_cards(
            source_cards,
            self.registry,
            evidence_required=(route in {"global_rag", "hybrid"}),
        )
        if route in {"global_rag", "hybrid"} and not source_check["source_provenance_ok"]:
            raise RAGNotReadyError("Frozen source provenance validation failed.")

        try:
            llm = self._get_llm()
        except LLMConfigurationError as exc:
            raise RAGNotReadyError(str(exc)) from exc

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

        parsed = None
        schema_error = None
        candidate = raw.text
        for attempt in range(2):
            try:
                parsed = parse_answer_json(candidate)
                schema_error = None
                break
            except AnswerSchemaError as exc:
                schema_error = str(exc)
                if attempt == 1:
                    break
                repair = await asyncio.to_thread(
                    llm.complete,
                    repair_prompt(candidate),
                    False,
                )
                candidate = repair.text

        if parsed is None:
            logger.error("rag_schema_failure: %s", schema_error)
            return {
                "answer": "I couldn't produce a safely structured answer for this request.",
                "sources": source_cards,
                "route": route,
                "safety_state": safety_state,
                "abstain": True,
                "response_mode": "schema_failure",
            }

        checks = validate_parsed_answer(
            parsed=parsed,
            route=route,
            allowed_evidence_labels=set(evidence_map),
            evidence_required=(route in {"global_rag", "hybrid"}),
        )
        if not checks["citation_provenance_ok"] and route in {"global_rag", "hybrid"}:
            return {
                "answer": (
                    "I couldn't verify the evidence citations in the generated answer, "
                    "so I won't present it as a grounded response."
                ),
                "sources": source_cards,
                "route": route,
                "safety_state": safety_state,
                "abstain": True,
                "response_mode": "citation_validation_failure",
            }

        if parsed.abstain:
            from app.services.chat import generate_clinical_knowledge_response
            fallback_ans = generate_clinical_knowledge_response(effective_question)
            if fallback_ans and "### 🧠 Clinical Epilepsy Knowledge Base" not in fallback_ans:
                return {
                    "answer": fallback_ans,
                    "sources": [],
                    "route": route,
                    "safety_state": safety_state,
                    "abstain": False,
                    "response_mode": "clinical_guideline_fallback",
                }

        return {
            "answer": parsed.answer,
            "sources": [] if parsed.abstain else source_cards,
            "route": route,
            "safety_state": safety_state,
            "abstain": parsed.abstain,
            "response_mode": "llm_abstain" if parsed.abstain else "llm_grounded",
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
