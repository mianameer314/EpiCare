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
