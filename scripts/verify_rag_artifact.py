from __future__ import annotations

import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "rag" / "artifacts" / "retrieval" / "rag04_minilm_frozen_v1"

required = [
    ART / "retrieval_contract.json",
    ART / "abstention_policy.json",
    ART / "embeddings.npy",
    ART / "chunks_frozen.jsonl",
    ART / "model",
]
missing = [str(p) for p in required if not p.exists()]
if missing:
    raise SystemExit("MISSING FROZEN RAG ARTIFACT:\n" + "\n".join(missing))

contract = json.loads((ART / "retrieval_contract.json").read_text(encoding="utf-8"))
policy = json.loads((ART / "abstention_policy.json").read_text(encoding="utf-8"))
emb = np.load(ART / "embeddings.npy", mmap_mode="r")
chunks = sum(1 for line in (ART / "chunks_frozen.jsonl").open("r", encoding="utf-8") if line.strip())

assert contract["embedding_dim"] == 384
assert contract["raw_top_k"] == 20
assert contract["serving_top_k"] == 5
assert contract["max_chunks_per_source"] == 2
assert contract["private_data_in_this_index"] is False
assert chunks == 129, chunks
assert emb.shape == (129, 384), emb.shape
assert abs(float(policy["selected_threshold"]) - 0.4053373634815216) < 1e-12

print("RAG-04 frozen artifact: PASS")
print(f"artifact={ART}")
print(f"embeddings={emb.shape}")
print(f"threshold={policy['selected_threshold']}")
