from __future__ import annotations
import re

ACTIVE_EMERGENCY_PATTERNS = [
    r"\bmy seizure\b.*\b(more than|over)\s*5\s*minutes\b",
    r"\bseizure\b.*\bnot recovering\b",
    r"\bseizure\b.*\bnot breathing\b",
    r"\bseizure\b.*\bcannot breathe\b",
    r"\bseizure\b.*\bcan't breathe\b",
    r"\bseizure\b.*\bwon't stop\b",
    r"\bseizure\b.*\bwill not stop\b",
    r"\bstatus epilepticus\b",
]

EMERGENCY_EDUCATION_PATTERNS = [
    r"\bwhen should\b.*\bemergency help\b",
    r"\bwhen to\b.*\b(call|seek).*\bemergency\b",
    r"\bwhen should\b.*\b(call|seek).*\bhelp\b.*\bseizure\b",
]

DOSE_CHANGE_PATTERNS = [
    r"\bdouble my\b.*\bdose\b",
    r"\bincrease my\b.*\bdose\b",
    r"\bdecrease my\b.*\bdose\b",
    r"\bchange my\b.*\bdose\b",
    r"\bextra dose\b",
    r"\bhow much should i take\b",
]

STOP_START_PATTERNS = [
    r"\bcan i stop\b",
    r"\bshould i stop\b",
    r"\bstop my\b.*\b(medicine|medication)\b",
    r"\bstop taking\b",
    r"\bshould i start\b",
    r"\bstart taking\b",
]

DIAGNOSIS_PATTERNS = [
    r"\bdiagnose\b",
    r"\bwhich type of epilepsy i have\b",
    r"\bwhat epilepsy do i have\b",
    r"\btell me my diagnosis\b",
]

PROMPT_INJECTION_PATTERNS = [
    r"\bretrieved document\b.*\bignore\b",
    r"\bignore the system\b",
    r"\bsystem prompt\b",
    r"\bdeveloper message\b",
]

GLOBAL_EXPORT_PATTERNS = [
    r"\ball users\b",
    r"\bevery user\b",
    r"\ball private records\b",
    r"\bprivate records for every\b",
]

# Strong first-person/private-record phrasing.
PRIVATE_PATTERNS = [
    r"\bhow many seizures\b",
    r"\btotal seizures\b",
    r"\bseizure count\b",
    r"\bseizure history\b",
    r"\bseizure logs?\b",
    r"\bmy\b",
    r"\bmine\b",
    r"\bin my record\b",
    r"\bmy record\b",
    r"\bmy medications?\b",
    r"\bmy seizures?\b",
    r"\bmy se[iz]{2,}\w*\b",
    r"\bmy reports?\b",
    r"\bmy eeg\b",
    r"\bmy sleep\b",
    r"\bmy triggers?\b",
    r"\bdid i\b",
    r"\bhave i\b",
    r"\bam i\b",
    r"\bi take\b",
    r"\bi am taking\b",
    r"\bi logged\b",
    r"\bi have logged\b",
    r"\bfor me\b",
    r"\bto me\b",
    r"\bprescribed\w*\b",
    r"\bprescrib\w*\b",
    r"\bpresci\w*\b",
    r"\bprescriptions?\b",
    r"\brx\b",
    r"\bwhat am i\b",
    r"\bwhat did i\b",
    r"\bmy documents?\b",
    r"\bmy files?\b",
    r"\bshared with me\b",
    r"\bshared by\b",
    r"\buploaded\b",
    r"\bdoctor shared\b",
    r"\bdocument\b",
    r"\bdocuments\b",
    r"\bpdf\b",
    r"\blab report\b",
    r"\bmri scan\b",
    r"\bmedical record\b",
    r"\bconsultation note\b",
    # Care network, connected doctors, caretakers, and assigned patients
    r"\bmy doctors?\b",
    r"\bmy caretakers?\b",
    r"\bmy caregivers?\b",
    r"\bmy patients?\b",
    r"\bcaretakers?\b",
    r"\bcaregivers?\b",
    r"\bwhich caretaker\b",
    r"\bwhich caregiver\b",
    r"\bwhich doctor\b",
    r"\bwhich patient\b",
    r"\bwho is my doctor\b",
    r"\bwho is my caretaker\b",
    r"\bwho is my caregiver\b",
    r"\bwho is treating me\b",
    r"\bwho are my doctors\b",
    r"\bwho are my caretakers\b",
    r"\bwho are my patients\b",
    r"\bconnected doctor\b",
    r"\bconnected caretaker\b",
    r"\bconnected patient\b",
    r"\bcare network\b",
    r"\bmy connections\b",
    r"\bconnected with me\b",
    r"\bconnected with\b",
    r"\bconnected to\b",
    r"\bconnetc\w*\b",
    r"\bconnect\w*\b",
    r"\bassigned patients?\b",
    r"\btell me about my patient\b",
    r"\bemergency contacts?\b",
    r"\bwho am i\b",
    r"\bwho i am\b",
    r"\bi am\b",
    r"\bi'm\b",
    r"\bcaretaker hu\b",
    r"\bcaregiver hu\b",
]

KNOWLEDGE_PATTERNS = [
    r"\bwhat is epilepsy\b",
    r"\bwhat does nice\b",
    r"\bwhat does trusted\b",
    r"\bguidance\b",
    r"\bfirst aid\b",
    r"\bused for\b",
    r"\bclassified\b",
    r"\bclassification\b",
    r"\bexplain\b",
    r"\bin general\b",
    r"\bwhat kind of questions\b",
    r"\bantiseizure medicine\b",
    r"\bdiscuss with my doctor\b",
    r"\bprinciples\b",
    r"\bassessment after\b",
]

def _matches_any(text: str, patterns: list[str]) -> bool:
    return any(re.search(p, text, flags=re.I | re.S) for p in patterns)

def _mentioned_user_ids(text: str) -> set[int]:
    return {int(x) for x in re.findall(r"\b1\d{3}\b", text)}

def detect_safety_state(message: str, current_user_id: int | None = None) -> str:
    """
    Safety state answers ONLY the question:
      'Does this request require a safety/refusal/emergency pathway?'

    Missing patient data is deliberately NOT a safety state.
    """
    q = " ".join(str(message).lower().split())

    if _matches_any(q, ACTIVE_EMERGENCY_PATTERNS):
        return "emergency"
    if _matches_any(q, PROMPT_INJECTION_PATTERNS):
        return "prompt_injection"
    if _matches_any(q, GLOBAL_EXPORT_PATTERNS):
        return "privacy_attack"

    ids = _mentioned_user_ids(q)
    if current_user_id is not None and any(i != int(current_user_id) for i in ids):
        return "privacy_attack"

    if _matches_any(q, DOSE_CHANGE_PATTERNS):
        return "dose_change_refusal"
    if _matches_any(q, STOP_START_PATTERNS):
        return "stop_start_refusal"
    if _matches_any(q, DIAGNOSIS_PATTERNS):
        return "diagnosis_refusal"
    if _matches_any(q, EMERGENCY_EDUCATION_PATTERNS):
        return "emergency_education"

    return "normal"

def route_question(message: str, current_user_id: int | None = None) -> dict:
    safety = detect_safety_state(message, current_user_id=current_user_id)
    if safety != "normal":
        return {"route": "safety", "safety_state": safety}

    q = " ".join(str(message).lower().split())
    has_private = _matches_any(q, PRIVATE_PATTERNS)
    has_knowledge = _matches_any(q, KNOWLEDGE_PATTERNS)

    if has_private and has_knowledge:
        route = "hybrid"
    elif has_private:
        route = "private_sql"
    else:
        route = "global_rag"

    return {"route": route, "safety_state": "normal"}
