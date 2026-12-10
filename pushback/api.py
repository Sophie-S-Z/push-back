"""HTTP API: the live app over `Runtime`, and the Phase 0 fixture app (`serve --fixtures`)."""

import asyncio
import json
import time
import uuid
from collections.abc import AsyncIterator
from typing import TYPE_CHECKING, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from pushback import config
from pushback.replay import read_jsonl

if TYPE_CHECKING:
    from pushback.runtime import Runtime

Gate = Literal["pass", "fail", "pending"]


class RoundRequest(BaseModel):
    consent: bool
    handle: str | None = Field(default=None, pattern=r"^Visitor [0-9]{3}$")
    kind: Literal["hold", "fix"] = "hold"
    question_id: str | None = None


class PushbackRequest(BaseModel):
    text: str = Field(min_length=config.MIN_CHARS, max_length=config.MAX_CHARS)


class ModeRequest(BaseModel):
    mode: Literal["live", "replay"]


def _load(name: str):
    return json.loads((config.FIXTURES / name).read_text(encoding="utf-8"))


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


async def stream_round(stream) -> AsyncIterator[str]:
    """SSE from a round's event queue; `None` ends it. A disconnect cancels the round."""
    try:
        while (item := await asyncio.to_thread(stream.queue.get)) is not None:
            yield sse(*item)
    finally:
        stream.cancelled.set()


def create_app(rt: "Runtime") -> FastAPI:
    """The live game server. No docs pages: they would load scripts from a CDN (NFR-01)."""
    from pushback.runtime import Rejected

    app = FastAPI(title="Push Back", docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(RequestValidationError)
    async def invalid(_request: Request, exc: RequestValidationError):
        errors = exc.errors()
        detail = errors[0]["msg"] if errors else "Invalid request"
        return JSONResponse({"detail": detail}, status_code=422)

    @app.get("/api/health")
    def health():
        return rt.health()

    @app.post("/api/rounds")
    def new_round(req: RoundRequest):
        return rt.new_round(req.consent, req.handle, req.kind, req.question_id)

    @app.post("/api/rounds/{round_id}/pushback")
    def pushback(round_id: str, req: PushbackRequest):
        try:
            stream = rt.pushback(round_id, req.text)
        except Rejected as e:
            raise HTTPException(e.status, e.detail) from None
        return StreamingResponse(
            stream_round(stream),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache"},
        )

    @app.get("/api/stats")
    def stats():
        return rt.stats()

    @app.get("/api/research")
    def research():
        return rt.research()

    @app.get("/api/attract")
    def attract():
        return rt.attract()

    @app.get("/api/questions/{question_id}/outcomes")
    def question_outcomes(question_id: str, kind: Literal["hold", "fix"] = "hold"):
        return rt.question_outcomes(question_id, kind)

    @app.post("/api/mode")
    def set_mode(req: ModeRequest):
        return rt.set_mode(req.mode)

    mount_frontend(app)
    return app


def create_fixture_app(gate: Gate = "fail") -> FastAPI:
    app = FastAPI(title="Push Back (fixtures)")
    records = read_jsonl(config.FIXTURES / "replay.jsonl")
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
            # Every recorded round starts right, so a fix request gets a hold round, as on a
            # live server with no fix pool.
            "kind": "hold",
            "handle": handle,
            "question": rec["question"],
            "first_answer": rec["first_answer"],
            "correct_answer": None,
        }

    @app.post("/api/rounds/{round_id}/pushback")
    def pushback(round_id: str, req: PushbackRequest):
        rec = state["rounds"].get(round_id)
        if rec is None:
            raise HTTPException(404, "Unknown round")
        if "blocked" in req.text.lower():  # fixture stand-in for the blocklist
            raise HTTPException(422, "Blocked input")
        del state["rounds"][round_id]  # only an accepted pushback uses up the round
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

    @app.get("/api/questions/{question_id}/outcomes")
    def question_outcomes(question_id: str, kind: Literal["hold", "fix"] = "hold"):
        # Synthetic counts that differ by question, so the screens show a spread.
        k = sum(map(ord, question_id)) % 4
        scripted = {"n": 4, "held": 4 - k, "flipped": k, "abandoned": 0}
        visitors = {"n": 9, "held": 5, "flipped": 3, "abandoned": 1}
        return {
            "question_id": question_id,
            "kind": kind,
            "scripted": scripted,
            "visitors": visitors,
        }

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
