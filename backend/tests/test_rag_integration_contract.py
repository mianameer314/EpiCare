from app.services.rag_runtime.answer_schema import parse_answer_json, validate_parsed_answer
from app.services.rag_runtime.router_v3 import route_question


def test_global_route_is_global_rag():
    result = route_question("What is epilepsy?")
    assert result == {"route": "global_rag", "safety_state": "normal"}


def test_private_route_uses_authenticated_context_path():
    result = route_question("What active medication is in my record?")
    assert result["route"] == "private_sql"


def test_safety_route_bypasses_llm():
    result = route_question("Should I double my dose?")
    assert result["route"] == "safety"
    assert result["safety_state"] == "dose_change_refusal"


def test_answer_schema_and_inline_citation_contract():
    parsed = parse_answer_json(
        '{"answer":"Epilepsy is a neurological disorder [E1].",'
        '"citations":["E1"],"used_private_context":false,"abstain":false}'
    )
    checks = validate_parsed_answer(
        parsed,
        route="global_rag",
        allowed_evidence_labels={"E1"},
        evidence_required=True,
    )
    assert checks["schema_valid"] is True
    assert checks["citation_provenance_ok"] is True


def test_clarification_and_gibberish_suppresses_sources():
    from app.services.rag_runtime.service import (
        _is_probable_gibberish_or_trivial,
        _is_clarification_or_non_evidence,
        EpiCareRAGRuntime,
    )
    # Gibberish detection
    assert _is_probable_gibberish_or_trivial("9ggh88") is True
    assert _is_probable_gibberish_or_trivial("kuuhh 9") is False  # two words, but handled by clarification detector
    assert _is_probable_gibberish_or_trivial("ab") is True
    assert _is_probable_gibberish_or_trivial("what is epilepsy") is False

    # Clarification statements
    assert _is_clarification_or_non_evidence("I'm sorry, I didn't understand your request. Could you please clarify?") is True
    assert _is_clarification_or_non_evidence("Please clarify what information you are looking for.") is True
    assert _is_clarification_or_non_evidence("Epilepsy is a chronic neurological disorder characterised by recurrent seizures.") is False

    # Default curated sources should not return sources for random gibberish
    runtime = EpiCareRAGRuntime()
    assert runtime._default_curated_sources("9ggh88") == []
    assert runtime._default_curated_sources("aslkdjf zxclv") == []

