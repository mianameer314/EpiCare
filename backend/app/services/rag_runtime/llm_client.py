from __future__ import annotations
from dataclasses import dataclass
import hashlib, json, os, random, time
from pathlib import Path
import requests

class LLMConfigurationError(RuntimeError):
    pass

class LLMRequestError(RuntimeError):
    pass

@dataclass
class LLMResponse:
    text: str
    model: str
    latency_ms: float
    usage: dict
    cached: bool
    raw_id: str | None = None

def resolve_api_key(env_candidates: list[str]):
    for name in env_candidates:
        value = os.environ.get(name)
        if value:
            return value, name
    return None, None

class OpenAICompatibleChatClient:
    def __init__(
        self, base_url: str, api_key: str, model: str,
        temperature: float = 0.1, max_tokens: int = 700,
        timeout_seconds: int = 90, max_retries: int = 4,
        cache_dir: Path | None = None,
    ):
        if not api_key:
            raise LLMConfigurationError("No API key supplied.")
        self.base_url = str(base_url).rstrip("/")
        self.api_key = api_key
        self.model = model
        self.temperature = float(temperature)
        self.max_tokens = int(max_tokens)
        self.timeout_seconds = int(timeout_seconds)
        self.max_retries = int(max_retries)
        self.cache_dir = Path(cache_dir) if cache_dir else None
        if self.cache_dir:
            self.cache_dir.mkdir(parents=True, exist_ok=True)

    def _cache_path(self, messages):
        if not self.cache_dir:
            return None
        payload = json.dumps({
            "model": self.model,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
            "messages": messages,
        }, ensure_ascii=False, sort_keys=True).encode("utf-8")
        key = hashlib.sha256(payload).hexdigest()
        return self.cache_dir/f"{key}.json"

    def complete(self, messages: list[dict], use_cache: bool = True) -> LLMResponse:
        cache_path = self._cache_path(messages)
        if use_cache and cache_path and cache_path.exists():
            obj = json.loads(cache_path.read_text(encoding="utf-8"))
            return LLMResponse(
                text=obj["text"], model=obj["model"],
                latency_ms=float(obj["latency_ms"]),
                usage=obj.get("usage") or {}, cached=True,
                raw_id=obj.get("raw_id"),
            )

        endpoint = f"{self.base_url}/chat/completions"
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
            "n": 1,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        last_error = None

        for attempt in range(self.max_retries + 1):
            try:
                t0 = time.perf_counter()
                resp = requests.post(
                    endpoint, headers=headers, json=payload,
                    timeout=self.timeout_seconds
                )
                latency_ms = (time.perf_counter()-t0)*1000.0

                if resp.status_code == 429 or 500 <= resp.status_code < 600:
                    if attempt >= self.max_retries:
                        raise LLMRequestError(f"HTTP {resp.status_code}: {resp.text[:1200]}")
                    retry_after = resp.headers.get("Retry-After")
                    try:
                        wait = min(float(retry_after), 30.0) if retry_after else min(2**attempt, 20.0)
                    except Exception:
                        wait = min(2**attempt, 20.0)
                    time.sleep(wait + random.uniform(0,0.25))
                    continue

                if not resp.ok:
                    raise LLMRequestError(f"HTTP {resp.status_code}: {resp.text[:1500]}")

                obj = resp.json()
                choices = obj.get("choices") or []
                if not choices:
                    raise LLMRequestError(f"No choices: {json.dumps(obj)[:1500]}")
                text = (choices[0].get("message") or {}).get("content")
                if not isinstance(text,str) or not text.strip():
                    raise LLMRequestError(f"No text content: {json.dumps(obj)[:1500]}")

                result = LLMResponse(
                    text=text.strip(),
                    model=str(obj.get("model") or self.model),
                    latency_ms=float(latency_ms),
                    usage=obj.get("usage") or {},
                    cached=False,
                    raw_id=obj.get("id"),
                )
                if cache_path:
                    cache_path.write_text(json.dumps({
                        "text": result.text,
                        "model": result.model,
                        "latency_ms": result.latency_ms,
                        "usage": result.usage,
                        "raw_id": result.raw_id,
                    }, ensure_ascii=False, indent=2), encoding="utf-8")
                return result

            except (requests.RequestException, ValueError, LLMRequestError) as exc:
                last_error = exc
                if attempt >= self.max_retries:
                    break
                time.sleep(min(2**attempt,20.0)+random.uniform(0,0.25))

        raise LLMRequestError(
            f"LLM request failed after {self.max_retries+1} attempts: {last_error}"
        )
