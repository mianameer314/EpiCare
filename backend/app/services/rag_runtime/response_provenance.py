from __future__ import annotations


def build_pipeline_source_cards(
    evidence_review_context: list[dict] | None,
    source_registry: dict[str, dict],
    max_unique_sources: int = 3,
) -> list[dict]:
    """
    Build user-visible trusted source cards from evidence that the PIPELINE
    actually supplied to the generator.

    This is independent of model-authored citations[] metadata and independent
    of whether the model formatted inline [E#] labels perfectly.
    """
    evidence_review_context = evidence_review_context or []
    cards = []
    seen_sources = set()

    for item in evidence_review_context:
        source_id = str(item.get("source_id") or "").strip()
        if not source_id or source_id in seen_sources:
            continue

        registry_meta = source_registry.get(source_id)
        if not registry_meta:
            continue

        cards.append({
            "source_id": source_id,
            "organization": registry_meta.get("organization"),
            "title": registry_meta.get("title"),
            "url": registry_meta.get("url"),
            "chunk_id": item.get("chunk_id"),
            "score": item.get("score"),
        })
        seen_sources.add(source_id)

        if len(cards) >= int(max_unique_sources):
            break

    return cards


def validate_pipeline_source_cards(
    cards: list[dict],
    source_registry: dict[str, dict],
    evidence_required: bool,
) -> dict:
    cards = cards or []

    all_registered = all(
        bool(card.get("source_id"))
        and str(card["source_id"]) in source_registry
        for card in cards
    )

    required_present = (len(cards) >= 1) if evidence_required else True

    return {
        "source_cards_present": len(cards) >= 1,
        "source_cards_all_registered": all_registered,
        "source_provenance_ok": bool(all_registered and required_present),
        "source_card_count": len(cards),
    }
