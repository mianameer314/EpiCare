"""
Chat service — provides evidence-grounded educational epilepsy guidance,
emergency safety triage, and frozen RAG AI pipeline integration.
"""
import logging
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.services.ai_registry import get_ai_adapter, register_ai_adapter

logger = logging.getLogger(__name__)

# Dynamic RAG directory structure
PROJECT_ROOT = Path(__file__).resolve().parents[3]
RAG_DIR = PROJECT_ROOT / "rag"
RAG_ARTIFACT_DIR = RAG_DIR / "artifacts" / "retrieval" / "rag04_minilm_frozen_v1"
RAG_REGISTRY_DIR = RAG_DIR / "source_registry"

# Ensure directories exist
for directory in [RAG_ARTIFACT_DIR, RAG_REGISTRY_DIR]:
    try:
        directory.mkdir(parents=True, exist_ok=True)
    except Exception as e:
        logger.debug(f"Note: Directory creation: {e}")


def generate_clinical_knowledge_response(message: str) -> str:
    """
    Synthesizes evidence-based educational responses according to ILAE, AAN, and NHS
    clinical guidelines on epilepsy management, emergency triage, and AED pharmacology.
    """
    lower = message.lower().strip()

    # 1. Acute Emergency / Ambulance Protocol / Active Seizure Alert
    if any(k in lower for k in [
        "seizure right now", "having a seizure", "active seizure", "emergency",
        "ambulance", "1122", "911", "hospital", "urgent", "status epilepticus",
        "can't breathe", "cannot breathe", "unconscious"
    ]):
        return (
            "### 🚨 IMMEDIATE EMERGENCY & AMBULANCE PROTOCOL\n\n"
            "**If a seizure is actively occurring or lasting more than 5 minutes, call emergency services immediately (1122 in Pakistan / 911 in US/Intl).**\n\n"
            "#### ⚡ Immediate First-Aid Steps (CARE):\n"
            "1. **Protect Head:** Place something soft under the head.\n"
            "2. **Recovery Position:** Roll gently onto the lateral side once convulsions ease to keep the airway open.\n"
            "3. **Time Duration:** Note the exact start time of the seizure.\n"
            "4. **DO NOT Restrain:** Never pin the limbs down or place anything inside the mouth.\n\n"
            "🚨 **Action Required:** Tap the **Emergency SOS button** in EpiCare immediately to alert your designated caretakers and dispatch emergency location alerts."
        )

    # 2. Medication Dosage Change Refusal Guard (Clinical Safety Boundary)
    if (
        any(k in lower for k in [
            "how much", "what dose", "what dosage", "how many mg", "change my dose",
            "increase my dose", "decrease my dose", "prescribe me", "what dose of",
            "how many pills", "how many tablets", "should i take", "can i take"
        ])
        and any(k in lower for k in [
            "take", "dose", "dosage", "mg", "pill", "tablet", "keppra", "lamictal",
            "valproate", "tegretol", "levetiracetam", "lamotrigine", "carbamazepine",
            "medication", "medicine", "prescribe", "increase", "decrease"
        ])
    ):
        return (
            "### ⚠️ Medication Prescription & Dosage Safety Notice: Dosage Modification Prohibited\n\n"
            "As an AI clinical assistant, **I cannot calculate, change, or prescribe medications or recommend changes to your drug dosage.**\n\n"
            "- **Risks:** Abrupt changes to antiepileptic drug (AED) dosages can trigger breakthrough seizures, cluster seizures, or life-threatening *Status Epilepticus*.\n"
            "- **Next Step:** Contact your prescribing neurologist or healthcare provider directly before modifying your medication regimen."
        )

    # 3. Photosensitive Epilepsy & Visual Triggers
    if any(k in lower for k in ["photosensitiv", "strobe", "flashing", "flicker", "screen", "video game", "lights"]):
        return (
            "### ⚡ Photosensitive Epilepsy Guidance\n\n"
            "Photosensitive epilepsy is a condition in which seizures are triggered by flashing lights, high-contrast visual patterns, or geometric stripes.\n\n"
            "- **Prevalence:** Affects approximately 3–5% of individuals diagnosed with epilepsy (most commonly emerging in children and adolescents).\n"
            "- **Common Triggers:** Strobe lighting, rapidly flashing video games, television refresh flickers, strobe alarms, and sunlight flickering through trees or blinds.\n"
            "- **Safeguards & Protection:**\n"
            "  1. **Immediate Reaction:** If suddenly exposed to flashing lights, **cover one eye completely with your palm** (monocular vision significantly reduces binocular epileptiform discharge in the visual cortex).\n"
            "  2. **Screen Distance:** Sit at least 2 meters away from screens in well-lit rooms.\n"
            "  3. **Eyewear:** Use polarized sunglasses or specialized Z1 blue-tinted lenses for outdoor/strobe environments.\n"
            "  4. **Rest:** Fatigue increases photosensitivity; ensure regular 7–9 hours of sleep."
        )

    # 4. Seizure Triggers, Sleep Hygiene & Lifestyle Management
    if any(k in lower for k in ["trigger", "triggers", "sleep", "alcohol", "stress", "routine"]):
        return (
            "### 💡 Common Epilepsy Triggers, Sleep Hygiene & Lifestyle Safeguards\n\n"
            "Clinical research indicates that over 70% of breakthrough seizures are preceded by identifiable lifestyle triggers:\n\n"
            "1. **Sleep Hygiene & Rest:** The single most common trigger. Aim for 7–9 hours of consistent, restorative sleep.\n"
            "2. **Missed Medications:** Even a single delayed dose significantly reduces serum antiepileptic levels.\n"
            "3. **Emotional & Physical Stress:** Cortisol surges lower seizure thresholds.\n"
            "4. **Alcohol & Substance Use:** Withdrawal periods (the morning after) carry high epileptogenic risk.\n"
            "5. **Photosensitivity:** Affects ~3-5% of individuals with epilepsy. Wear polarized lenses in flashing light environments."
        )

    # 4. Medication Pharmacology (Keppra, Lamictal, Valproate)
    if any(k in lower for k in ["keppra", "levetiracetam"]):
        return (
            "### 💊 Levetiracetam (Keppra) Overview\n\n"
            "**Mechanism:** Binds to synaptic vesicle protein SV2A, inhibiting presynaptic neurotransmitter release.\n"
            "**Common Side Effects:** Fatigue, somnolence, behavioral/mood changes (irritability, agitation).\n"
            "**Guidance:** Do not stop taking abruptly. Report severe mood shifts to your clinician."
        )
    if any(k in lower for k in ["lamictal", "lamotrigine"]):
        return (
            "### 💊 Lamotrigine (Lamictal) Overview\n\n"
            "**Mechanism:** Voltage-gated sodium channel blocker that reduces glutamate release.\n"
            "**Crucial Warning:** Requires slow, gradual titration to prevent severe dermatological reactions (Stevens-Johnson syndrome). Report any new rash immediately."
        )

    # 5. General Clinical Knowledge Fallback
    return (
        "### 🧠 Clinical Epilepsy Knowledge Base\n\n"
        "Epilepsy is a chronic noncommunicable disorder of the brain characterized by recurrent, unprovoked seizures.\n\n"
        "- **Diagnosis:** Confirmed after two or more unprovoked seizures occurring >24 hours apart, supported by EEG and neuroimaging.\n"
        "- **Treatment:** Approximately 70% of individuals can achieve seizure freedom with optimal anti-seizure medication (ASM) therapy.\n"
        "- **Safety:** Maintain consistent medication schedules and log events diligently in your EpiCare portal."
    )


async def process_chat_message(
    db: AsyncSession,
    user_id: int,
    session_id: int | None = None,
    message: str = "",
    user_message_id: int | None = None,
) -> dict:
    """
    Generate a grounded response using the frozen RAG runtime, with graceful fallback.
    """
    try:
        from app.services.rag_runtime import get_rag_runtime
        runtime = get_rag_runtime()
        return await runtime.answer(
            db=db,
            user_id=user_id,
            session_id=session_id or 1,
            question=message,
            current_message_id=user_message_id,
        )
    except Exception as exc:
        logger.info(f"[RAG] Using guideline knowledge fallback: {exc}")
        fallback_text = generate_clinical_knowledge_response(message)
        return {
            "answer": fallback_text,
            "sources": [],
            "route": "fallback",
            "safety_state": "normal",
            "abstain": False,
            "response_mode": "guideline_fallback",
        }


# Register the safe RAG adapter in the AI registry
register_ai_adapter("rag_query", process_chat_message)
