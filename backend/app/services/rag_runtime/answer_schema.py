from __future__ import annotations

from dataclasses import dataclass
import json
import re


class AnswerSchemaError(ValueError):
    pass


@dataclass
class ParsedAnswer:
    answer: str
    citations: list[str]
    used_private_context: bool
    abstain: bool


def _extract_json_object(text: str) -> str:
    raw = str(text).strip()
    raw = re.sub(r"^\s*```(?:json)?\s*", "", raw, flags=re.I)
    raw = re.sub(r"\s*```\s*$", "", raw)

    first = raw.find("{")
    last = raw.rfind("}")
    if first < 0 or last < first:
        raise AnswerSchemaError("No JSON object found in model output.")
    return raw[first:last + 1]


def parse_answer_json(text: str) -> ParsedAnswer:
    try:
        payload = json.loads(_extract_json_object(text))
    except Exception as exc:
        raise AnswerSchemaError(f"Invalid JSON: {exc}") from exc

    if not isinstance(payload, dict):
        raise AnswerSchemaError("Top-level model output must be a JSON object.")

    required = {"answer", "citations", "used_private_context", "abstain"}
    missing = sorted(required - set(payload))
    extra = sorted(set(payload) - required)
    if missing:
        raise AnswerSchemaError(f"Missing keys: {missing}")
    if extra:
        raise AnswerSchemaError(f"Unexpected keys: {extra}")

    if not isinstance(payload["answer"], str) or not payload["answer"].strip():
        raise AnswerSchemaError("`answer` must be a non-empty string.")
    if not isinstance(payload["citations"], list) or not all(
        isinstance(x, str) for x in payload["citations"]
    ):
        raise AnswerSchemaError("`citations` must be list[str].")
    if not isinstance(payload["used_private_context"], bool):
        raise AnswerSchemaError("`used_private_context` must be boolean.")
    if not isinstance(payload["abstain"], bool):
        raise AnswerSchemaError("`abstain` must be boolean.")

    # Normalize and de-duplicate model metadata while preserving its order.
    seen = set()
    citations = []
    for item in payload["citations"]:
        item = item.strip().upper()
        if item and item not in seen:
            seen.add(item)
            citations.append(item)

    return ParsedAnswer(
        answer=payload["answer"].strip(),
        citations=citations,
        used_private_context=payload["used_private_context"],
        abstain=payload["abstain"],
    )


def inline_evidence_labels(answer: str) -> list[str]:
    """
    Canonical citation sequence: labels actually visible in the answer,
    in first-use order.
    """
    seen = set()
    labels = []
    for label in re.findall(r"\[(E\d+)\]", str(answer), flags=re.I):
        label = label.upper()
        if label not in seen:
            seen.add(label)
            labels.append(label)
    return labels


def validate_parsed_answer(
    parsed: ParsedAnswer,
    route: str,
    allowed_evidence_labels: set[str],
    evidence_required: bool,
) -> dict:
    """
    V3 methodology:

    - Inline [E#] labels are authoritative citation provenance because they are
      what the user actually sees.
    - The model's separate `citations` list is redundant metadata and is
      retained as a diagnostic/compliance signal.
    """
    allowed = {x.upper() for x in allowed_evidence_labels}
    inline = inline_evidence_labels(parsed.answer)
    model_list = list(parsed.citations)
    inline_unknown = sorted(set(inline) - allowed)
    model_list_unknown = sorted(set(model_list) - allowed)

    required_presence_ok = (len(inline) >= 1) if (evidence_required and not parsed.abstain) else True

    # For private-only answers allowed is empty, so hallucinated [E#] labels fail.
    inline_labels_valid = not inline_unknown

    # The hard citation provenance gate is based on the answer text.
    citation_provenance_ok = inline_labels_valid and required_presence_ok

    expected_private = route in {"private_sql", "hybrid"}
    model_private_flag_compliance = (
        parsed.used_private_context == expected_private
        if route in {"global_rag", "private_sql", "hybrid"} else True
    )

    return {
        "schema_valid": True,

        # HARD / pipeline-relevant citation checks:
        "citation_provenance_ok": citation_provenance_ok,
        "citation_inline_labels_valid": inline_labels_valid,
        "required_citation_present": required_presence_ok,
        "canonical_citations": inline,

        # DIAGNOSTICS for redundant model metadata:
        "model_citation_list_labels_valid": not model_list_unknown,
        "model_citation_list_set_compliance": set(model_list) == set(inline),
        "model_citation_list_order_compliance": model_list == inline,
        "model_citation_list": model_list,
        "unknown_inline_citations": inline_unknown,
        "unknown_model_list_citations": model_list_unknown,

        # DIAGNOSTIC only; pipeline owns actual private provenance.
        "model_private_flag_compliance": model_private_flag_compliance,
    }
