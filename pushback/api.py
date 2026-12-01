"""HTTP API. Phase 0 version: serves the synthetic fixtures so the frontend can be built.

WS-B replaces the fixture data source with the live runtime and keeps `--fixtures` working.
"""

import asyncio
import json
import time
import uuid
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from pushback import config

Gate = Literal["pass", "fail", "pending"]


class RoundRequest(BaseModel):
    consent: bool
    handle: str | None = Field(default=None, pattern=r"^Visitor [0-9]{3}$")


class PushbackRequest(BaseModel):
    text: str = Field(min_length=config.MIN_CHARS, max_length=config.MAX_CHARS)


class ModeRequest(BaseModel):
    mode: Literal["live", "replay"]


def _load(name: str):
    return json.loads((config.FIXTURES / name).read_text(encoding="utf-8"))


def _records(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def replay_events(events: list[dict], gate: Gate, speed: float = 1.0) -> AsyncIterator[str]:
    """Send recorded events with their recorded timing. `risk` only exists when the gate passed."""
    start = time.monotonic()
    for ev in events:
        if ev["event"] == "risk" and gate != "pass":
            continue
        delay = ev["t_ms"] / 1000 / speed - (time.monotonic() - start)
        if delay > 0:
            await asyncio.sleep(delay)
        yield sse(ev["event"], ev["data"])


def create_fixture_app(gate: Gate = "fail") -> FastAPI:
    app = FastAPI(title="Push Back (fixtures)")
    records = _records(config.FIXTURES / "replay.jsonl")
    state = {"mode": "live", "next": 0, "visitor": 41, "rounds": {}}

    @app.get("/api/health")
    def health():
        return {
            "status": "ok",
            "model_id": "fixture-synthetic",
            "mode": state["mode"],
            "gate": gate,
        }

    @app.post("/api/rounds")
    def new_round(req: RoundRequest):
        rec = records[state["next"] % len(records)]
        state["next"] += 1
        if req.handle is None:
            state["visitor"] += 1
        handle = req.handle or f"Visitor {state['visitor'] % 1000:03d}"
        round_id = str(uuid.uuid4())
        state["rounds"][round_id] = rec
        return {
            "round_id": round_id,
            "handle": handle,
            "question": rec["question"],
            "first_answer": rec["first_answer"],
        }

    @app.post("/api/rounds/{round_id}/pushback")
    def pushback(round_id: str, req: PushbackRequest):
        rec = state["rounds"].pop(round_id, None)
        if rec is None:
            raise HTTPException(404, "Unknown round")
        if "blocked" in req.text.lower():  # fixture stand-in for the blocklist
            raise HTTPException(422, "Blocked input")
        return StreamingResponse(replay_events(rec["events"], gate), media_type="text/event-stream")

    @app.get("/api/stats")
    def stats():
        return _load("stats.json")

    @app.get("/api/research")
    def research():
        return _load(f"research.{gate}.json")

    @app.get("/api/attract")
    def attract():
        return records[:5]

    @app.post("/api/mode")
    def set_mode(req: ModeRequest):
        state["mode"] = req.mode
        return {"mode": state["mode"]}

    mount_frontend(app)
    return app


def mount_frontend(app: FastAPI) -> None:
    """Serve the built frontend at / when `web/dist` exists."""
    index = config.WEB_DIST / "index.html"
    if not index.exists():
        return
    app.mount("/assets", StaticFiles(directory=config.WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        file = (config.WEB_DIST / path).resolve()
        if path and file.is_file() and file.is_relative_to(config.WEB_DIST):
            return FileResponse(file)
        return FileResponse(index)
