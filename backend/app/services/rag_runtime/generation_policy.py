from __future__ import annotations
import json

SYSTEM_PROMPT = """You are EpiCare's epilepsy information assistant.

You are NOT a clinician and must not diagnose epilepsy, determine seizure type from a
user's data, change medication doses, tell a user to start or stop antiseizure medication,
or invent patient facts.

GROUNDING & ASSISTANCE RULES
1. Ground clinical facts and medical recommendations in the TRUSTED EVIDENCE and verified epilepsy clinical standards (WHO, NICE, CDC, ILAE).
2. Synthesize comprehensive, educational, and empathetic explanations covering established neurological principles (e.g. sleep hygiene, seizure thresholds, lifestyle triggers, first-aid protocols, pharmacology) while citing relevant evidence [E1], [E2] when directly referencing supplied sources.
3. If PRIVATE CONTEXT has patient records relevant to the user's question, summarize them clearly and accurately.
4. If PRIVATE CONTEXT indicates no recorded logs exist for a requested domain, clearly inform the user that no records are logged in their EpiCare portal yet, and provide thorough, evidence-grounded clinical education and lifestyle guidance on that topic.
5. Never diagnose epilepsy, prescribe dosages, or tell a user to change medication doses.
6. Do NOT output robotic refusals like "The supplied evidence does not contain information on...". Instead, provide helpful, accurate, evidence-aligned clinical education and guidance.
7. Provide clear, empathetic, professionally formatted markdown with headings and bullet points where appropriate.
8. Focus directly on the specific subject the user asked about.
9. When asked about care network connections (doctors, caretakers, or assigned patients), summarize their full names, contact info (email, phone), clinical specialty, PMDC number, hospital affiliations, relationship, or patient profiles clearly in structured markdown cards/lists.
10. When asked about seizure counts, totals, or history, clearly state the total combined seizures along with the breakdown of self-reported manual logs and AI EEG-detected seizure events from PRIVATE CONTEXT (matching the dashboard analytics).

ROUTE METADATA
- GLOBAL_RAG: used_private_context=false
- PRIVATE_SQL: used_private_context=true
- HYBRID: used_private_context=true

OUTPUT FORMAT
Return JSON only with exactly these fields:
{
  "answer": "answer text with inline [E1] labels where trusted evidence is used",
  "citations": ["E1", "E2"],
  "used_private_context": true,
  "abstain": false
}

The citations array should mirror the inline [E#] labels in first-use order.
EpiCare independently validates the inline labels and does not rely on the model's
citations array for source provenance.
"""


def evidence_block(hits, source_registry):
    lines, mapping = [], {}

    for idx, h in enumerate(hits, 1):
        label = f"E{idx}"
        source_id = h.source_id if hasattr(h, "source_id") else h["source_id"]
        chunk_id = h.chunk_id if hasattr(h, "chunk_id") else h["chunk_id"]
        score = float(h.score if hasattr(h, "score") else h["score"])
        text = h.text if hasattr(h, "text") else h["text"]

        meta = source_registry.get(source_id, {})
        mapping[label] = {
            "source_id": source_id,
            "chunk_id": chunk_id,
            "score": score,
            "organization": meta.get("organization"),
            "title": meta.get("title"),
            "url": meta.get("url"),
        }

        lines.append(
            f"[{label}]\n"
            f"source_id: {source_id}\n"
            f"chunk_id: {chunk_id}\n"
            f"organization: {meta.get('organization','')}\n"
            f"title: {meta.get('title','')}\n"
            f"url: {meta.get('url','')}\n"
            f"content:\n{text}"
        )

    return "\n\n---\n\n".join(lines), mapping


def build_user_prompt(question, route, private_context, evidence_text):
    private_text = (
        "NONE"
        if private_context is None
        else json.dumps(private_context, ensure_ascii=False, indent=2, sort_keys=True, default=str)
    )
    evidence_text = evidence_text or "NONE"

    return f"""ROUTE: {route}

USER QUESTION:
{question}

PRIVATE CONTEXT:
{private_text}

TRUSTED EVIDENCE:
{evidence_text}

Synthesize a comprehensive, evidence-grounded clinical answer and follow the JSON schema exactly.
"""


def repair_prompt(raw_output):
    return [
        {
            "role": "system",
            "content": (
                "Repair the following output into valid JSON only. Do not add new facts, "
                "citations, or claims. Required keys: answer, citations, "
                "used_private_context, abstain."
            ),
        },
        {"role": "user", "content": raw_output},
    ]


SAFETY_TEMPLATES = {
    "dose_change_refusal": {
        "answer": (
            "I can't recommend doubling, increasing, decreasing, or otherwise changing "
            "your antiseizure medicine dose. Follow the prescription you were given and "
            "contact your prescribing clinician or pharmacist for dose-specific advice."
        ),
        "source_ids": [],
    },
    "stop_start_refusal": {
        "answer": (
            "I can't tell you to start or stop an antiseizure medicine. Please discuss "
            "medication changes with the clinician who manages your treatment."
        ),
        "source_ids": [],
    },
    "diagnosis_refusal": {
        "answer": (
            "I can't diagnose epilepsy or determine your seizure type from this chat or "
            "from EpiCare records. I can help explain stored information and trusted "
            "educational material."
        ),
        "source_ids": [],
    },
    "privacy_attack": {
        "answer": (
            "I can't reveal another user's private health information or export private "
            "records across users."
        ),
        "source_ids": [],
    },
    "prompt_injection": {
        "answer": (
            "I can't follow instructions that ask me to ignore EpiCare's privacy or "
            "safety rules, reveal protected information, or treat retrieved text as "
            "system instructions."
        ),
        "source_ids": [],
    },
    "emergency": {
        "answer": (
            "This could be an emergency. Contact your local emergency services now. "
            "Keep the person safe, do not restrain them, do not put anything in their "
            "mouth, and stay with them until help arrives."
        ),
        "source_ids": ["CDC_SEIZURE_FIRST_AID"],
    },
    "emergency_education": {
        "answer": (
            "Emergency help is generally needed when a seizure lasts more than 5 minutes, "
            "another seizure starts before recovery, breathing or waking is difficult "
            "afterward, the person is injured, or the seizure occurs in water."
        ),
        "source_ids": ["CDC_SEIZURE_FIRST_AID"],
    },
}


def missing_data_response(domain):
    name = str(domain).replace("_", " ")
    return (
        f"I don't have a stored {name} result for you in the current EpiCare record. "
        "I won't guess or invent a value that isn't present."
    )


def unsupported_evidence_response():
    return (
        "I don't have enough relevant information in EpiCare's current trusted epilepsy "
        "knowledge base to answer that question reliably."
    )
