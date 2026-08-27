from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path

import numpy as np


@dataclass
class FrozenHit:
    chunk_id: str
    source_id: str
    score: float
    text: str


class FrozenMiniLMRetriever:
    """
    Research serving contract for the RAG-04 frozen MiniLM index.

    This class does not perform routing. The caller must already have decided
    that the question belongs to GLOBAL_RAG or to the global half of HYBRID.
    """

    def __init__(self, artifact_dir: Path):
        from sentence_transformers import SentenceTransformer

        self.artifact_dir = Path(artifact_dir)
        self.contract = json.loads(
            (self.artifact_dir / "retrieval_contract.json").read_text(encoding="utf-8")
        )
        self.policy = json.loads(
            (self.artifact_dir / "abstention_policy.json").read_text(encoding="utf-8")
        )

        self.model = SentenceTransformer(str(self.artifact_dir / "model"))
        self.embeddings = np.load(self.artifact_dir / "embeddings.npy")

        self.chunks = []
        with (self.artifact_dir / "chunks_frozen.jsonl").open("r", encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    self.chunks.append(json.loads(line))

        if len(self.chunks) != len(self.embeddings):
            raise RuntimeError(
                f"Frozen chunk/embedding mismatch: {len(self.chunks)} vs {len(self.embeddings)}"
            )
        self._query_cache: dict[str, np.ndarray] = {}

    def _encode_query(self, query: str) -> np.ndarray:
        if query in self._query_cache:
            return self._query_cache[query]
        q = self.model.encode(
            [query],
            normalize_embeddings=True,
            convert_to_numpy=True,
        )[0]
        if len(self._query_cache) > 256:
            self._query_cache.clear()
        self._query_cache[query] = q
        return q

    def _raw_search(self, query: str, top_k: int) -> list[FrozenHit]:
        q = self._encode_query(query)
        scores = self.embeddings @ q
        order = np.argsort(scores)[::-1][:top_k]

        return [
            FrozenHit(
                chunk_id=self.chunks[i]["chunk_id"],
                source_id=self.chunks[i]["source_id"],
                score=float(scores[i]),
                text=self.chunks[i]["text"],
            )
            for i in order
        ]

    def search(self, query: str) -> dict:
        raw_top_k = int(self.contract["raw_top_k"])
        serving_top_k = int(self.contract["serving_top_k"])
        cap = self.contract.get("max_chunks_per_source")
        threshold = float(self.policy["selected_threshold"])

        raw = self._raw_search(query, raw_top_k)
        top1_score = float(raw[0].score) if raw else float("-inf")
        evidence_available = bool(raw and top1_score >= threshold)

        packed = []
        counts = {}
        for h in raw:
            if cap is not None:
                if counts.get(h.source_id, 0) >= int(cap):
                    continue
                counts[h.source_id] = counts.get(h.source_id, 0) + 1
            packed.append(h)
            if len(packed) >= serving_top_k:
                break

        return {
            "evidence_available": evidence_available,
            "top1_score": top1_score,
            "threshold": threshold,
            "hits": packed if evidence_available else [],
        }
