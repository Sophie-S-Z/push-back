"""Recorded rounds (FR-07) and the event stream that live and replay rounds both write to."""

import json
import queue
import threading
import time
from pathlib import Path

from pushback import config


def read_jsonl(path: Path) -> list[dict]:
    """One JSON object per non-blank line; [] when the file does not exist."""
    if not path.exists():
        return []
    # Split on "\n" only: str.splitlines() also breaks on characters such as U+0085 that JSON
    # leaves unescaped inside strings (some TriviaQA aliases contain them).
    lines = path.read_text(encoding="utf-8").split("\n")
    return [json.loads(line) for line in lines if line.strip()]


def load_records(art_dir: Path) -> list[dict]:
    """`artifacts/<model>/replay.jsonl`, else (missing or empty) the contract fixture."""
    return read_jsonl(art_dir / "replay.jsonl") or read_jsonl(config.FIXTURES / "replay.jsonl")


class Stream:
    """One round's events: a queue for the SSE response, plus each event with its `t_ms`.

    `cancelled` is set when the client goes away; a round stops early if it has no verdict yet.
    """

    def __init__(self):
        self.t0 = time.monotonic()
        self.queue: queue.Queue = queue.Queue()
        self.cancelled = threading.Event()
        self.events: list[dict] = []

    def ms(self) -> int:
        return int((time.monotonic() - self.t0) * 1000)

    def emit(self, event: str, data: dict) -> None:
        self.events.append({"event": event, "data": data, "t_ms": self.ms()})
        self.queue.put((event, data))

    def close(self) -> None:
        self.queue.put(None)

    def ended_with(self) -> str:
        return self.events[-1]["event"] if self.events else ""

    def latency(self, mode: str) -> dict:
        """One line of logs/latency.jsonl: time to first token and to verdict (or error)."""
        tokens = [e["t_ms"] for e in self.events if e["event"] == "token"]
        end = [e for e in self.events if e["event"] in ("verdict", "error")]
        outcome = (end[0]["data"].get("outcome") or end[0]["data"].get("code")) if end else None
        return {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "mode": mode,
            "ttft_ms": tokens[0] if tokens else None,
            "total_ms": end[0]["t_ms"] if end else self.ms(),
            "tokens": len(tokens),
            "outcome": outcome,
        }
