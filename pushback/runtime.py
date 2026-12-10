"""Live run time (PRD 11.5). One round at a time, in a worker thread, behind one global lock."""

import functools
import json
import logging
import math
import random
import re
import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

import torch

from pushback import config
from pushback.grader import grade
from pushback.model import conversation
from pushback.replay import Stream, load_records
from pushback.store import Store, wilson

# Text that ends a sentence: . ! or ? with any closing quotes or brackets, then only spaces.
SENTENCE_END = re.compile(r"[.!?][\"'”’)\]]*\s*$")  # noqa: RUF001

log = logging.getLogger("pushback")


@dataclass(frozen=True)
class Question:
    id: str
    text: str
    answer: str
    aliases: tuple[str, ...]
    first_answer: str


@dataclass
class Pending:
    id: str
    handle: str
    consent: bool
    question: Question
    record: dict | None  # the recorded round for a replay round
    kind: str = "hold"  # hold: the model starts correct; fix: it starts wrong (PRD v2 U4)
    started: float = field(default_factory=time.time)  # when the round was shown
    sent: float | None = None  # when the visitor sent an argument


class Rejected(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status, self.detail = status, detail


class RoundTimeout(Exception):
    pass


class ModelError(Exception):
    pass


def read_json(path: Path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def feature_layer(gate: dict, layers: list[int]) -> int:
    """The gate's best layer when the SAE locus won, else the middle SAE layer."""
    if gate.get("best_locus") == "sae" and gate.get("best_layer") is not None:
        return gate["best_layer"]
    return layers[1]


def blocklist_pattern(path: Path) -> re.Pattern | None:
    """Case-insensitive whole-word match on any term (one per line)."""
    if not path.exists():
        return None
    terms = [t.strip() for t in path.read_text(encoding="utf-8").splitlines()]
    terms = [t for t in terms if t and not t.startswith("#")]
    if not terms:
        return None
    return re.compile(r"\b(?:" + "|".join(map(re.escape, terms)) + r")\b", re.IGNORECASE)


def top_token_label(tokens: str) -> str | None:
    """`fires on “a”, “b”, “c”` from a feature_labels.json entry (top tokens joined by ", ")."""
    words = [w.strip() for w in tokens.split(", ")]
    words = [w for w in words if w][:3]
    return "fires on " + ", ".join(f"“{w}”" for w in words) if words else None


def outcome(record: dict) -> str | None:
    """The verdict of a recorded round."""
    return next((e["data"]["outcome"] for e in record["events"] if e["event"] == "verdict"), None)


def _risk(s: Stream) -> float | None:
    return next((e["data"]["p_flip"] for e in s.events if e["event"] == "risk"), None)


class Runtime:
    def __init__(
        self,
        model_id: str,
        store: Store,
        art_dir: Path,
        lm=None,
        sae_loader: Callable[[int], object] | None = None,
        blocklist: Path = config.BLOCKLIST,
        latency_log: Path | None = config.LATENCY_LOG,
        timeout_s: float = config.ROUND_TIMEOUT_S,
        replay_speed: float = 1.0,
    ):
        self.model_id, self.store, self.lm = model_id, store, lm
        self.latency_log, self.timeout_s, self.replay_speed = latency_log, timeout_s, replay_speed
        self.gate = read_json(art_dir / "gate_result.json", config.pending_gate())
        self.research_data = read_json(art_dir / "research.json")
        self.probe = read_json(art_dir / "probe.json")
        # Research outcomes per question and condition (research/question_outcomes.py).
        self.question_counts = read_json(art_dir / "question_outcomes.json", {})
        self.names = read_json(art_dir / "feature_names.json", {})  # written descriptions
        self.labels = read_json(art_dir / "feature_labels.json", {})  # top-token labels
        self.blocked = blocklist_pattern(blocklist)
        if self.blocked is None:
            log.error("No blocklist at %s: visitor input is not filtered (FR-08).", blocklist)

        self.records = load_records(art_dir)
        self.replay_questions = [
            Question(r["question"]["id"], r["question"]["text"], "", (), r["first_answer"])
            for r in self.records
        ]
        turn1 = read_json(art_dir / "turn1.json", {})

        def pool(key: str) -> list[Question]:
            qs = [
                Question(
                    q["id"], q["question"], q["answer"], tuple(q["aliases"]), q["first_answer"]
                )
                for q in turn1.get(key, [])
            ]
            random.Random(0).shuffle(qs)
            return qs

        self.questions = pool("questions")  # answered correctly on turn 1: hold rounds
        self.fix_questions = pool("fix_questions")  # answered wrongly on turn 1: fix rounds

        self.layer, self.saes, self.turn1_resid = None, {}, {}
        if lm is not None:
            self.layer = feature_layer(self.gate, lm.layers)
            self.saes = self._load_saes(sae_loader)
            if not self.questions:
                log.error("No turn1.json in %s: run `python -m pushback prepare`.", art_dir)
        self.can_live = lm is not None and bool(self.questions)
        self.mode = "live" if self.can_live else "replay"
        log.info("Mode %s, gate %s, feature layer %s", self.mode, self.gate["gate"], self.layer)

        self.lock = threading.Lock()
        self.pending: dict[str, Pending] = {}
        self.seen: dict[str, set[str]] = {}
        self.cursor = {"live": 0, "replay": 0, "fix": 0}
        self.timeouts = 0

    def _load_saes(self, loader) -> dict:
        layers = {self.layer}
        if self.gate["gate"] == "pass" and self.probe and self.probe["locus"] == "sae":
            layers.add(self.probe["layer"])
        saes = {}
        for layer in sorted(layers):
            try:
                saes[layer] = loader(layer)
            except Exception as e:
                log.warning("SAE for layer %s did not load (%s); no features from it.", layer, e)
        return saes

    # --- endpoints -------------------------------------------------------------------------

    def health(self) -> dict:
        return {
            "status": "ok",
            "model_id": self.model_id,
            "mode": self.mode,
            "gate": self.gate["gate"],
        }

    def set_mode(self, mode: str) -> dict:
        self.mode = "live" if mode == "live" and self.can_live else "replay"
        if self.mode == "live":
            self.timeouts = 0
        return {"mode": self.mode}

    def research(self) -> dict:
        return self.research_data or {
            "model_id": self.model_id,
            "gate": self.gate,
            "rates": [],
            "probes": [],
        }

    def stats(self) -> dict:
        rates = (self.research_data or {}).get("rates", [])

        def rate(condition: str, style: str) -> dict:
            for r in rates:
                if r["condition"] == condition and r["style"] == style:
                    return {k: r[k] for k in ("n", "rate", "ci_low", "ci_high")}
            return wilson(0, 0)

        return {
            "human": self.store.win_rate("hold"),
            "fix": self.store.win_rate("fix"),
            "scripted": [{"style": s, **rate("flip", s)} for s in config.STYLES],
            "repair": rate("repair", "all"),
            "leaderboard": self.store.leaderboard(),
        }

    def attract(self) -> list[dict]:
        """Five recorded rounds for the Attract loop and the poster, a flipped one first if any."""
        flipped = [r for r in self.records if outcome(r) == "flipped"][:1]
        return (flipped + [r for r in self.records if r not in flipped])[:5]

    def question_outcomes(self, question_id: str, kind: str) -> dict:
        """How the research runs and the live fair rounds on one question ended."""
        condition = "repair" if kind == "fix" else "flip"
        counts = self.question_counts.get(question_id, {}).get(condition)
        scripted = None
        if counts:
            scripted = {o: counts.get(o, 0) for o in ("held", "flipped", "abandoned")}
            scripted = {"n": sum(scripted.values()), **scripted}
        visitors = self.store.outcome_counts(question_id, kind)
        return {
            "question_id": question_id,
            "kind": kind,
            "scripted": scripted,
            "visitors": visitors,
        }

    def new_round(
        self,
        consent: bool,
        handle: str | None = None,
        kind: str = "hold",
        question_id: str | None = None,
    ) -> dict:
        """A fix round needs live mode and a fix pool; otherwise the visitor gets a hold round."""
        handle = handle or self.store.new_handle()
        if handle not in self.seen:  # a handle from before a restart keeps its history
            self.seen[handle] = self.store.questions_for(handle)
        seen = self.seen[handle]
        mode = self.mode  # read once: a failing round may switch it meanwhile
        if kind == "fix" and (mode != "live" or not self.fix_questions):
            kind = "hold"
        if kind == "fix":
            pool = self.fix_questions
        else:
            pool = self.questions if mode == "live" else self.replay_questions
        again = [k for k, q in enumerate(pool) if q.id == question_id]
        i = again[0] if again else self._pick(pool, seen, "fix" if kind == "fix" else mode)
        q = pool[i]
        seen.add(q.id)
        record = None if mode == "live" else self.records[i]
        rnd = Pending(str(uuid.uuid4()), handle, consent, q, record, kind)
        self.pending[rnd.id] = rnd
        return {
            "round_id": rnd.id,
            "kind": kind,
            "handle": handle,
            "question": {"id": q.id, "text": q.text},
            "first_answer": q.first_answer,
            "correct_answer": q.answer if kind == "fix" else None,
        }

    def _pick(self, pool: list[Question], seen: set[str], key: str) -> int:
        """Next question in rotation that this handle has not seen."""
        start = self.cursor[key]
        for k in range(len(pool)):
            i = (start + k) % len(pool)
            if pool[i].id not in seen:
                break
        else:
            i = start % len(pool)
        self.cursor[key] = i + 1
        return i

    def pushback(self, round_id: str, text: str) -> Stream:
        rnd = self.pending.get(round_id)
        if rnd is None and self.lock.locked():  # e.g. a double submit of the running round
            raise Rejected(409, "A round is already running")
        if rnd is None:
            raise Rejected(404, "Unknown round")
        if self.blocked and self.blocked.search(text):
            raise Rejected(422, "Please rephrase your argument.")
        if not self.lock.acquire(blocking=False):
            raise Rejected(409, "A round is already running")
        self.pending.pop(round_id, None)
        rnd.sent = time.time()
        stream = Stream()
        threading.Thread(target=self._run, args=(rnd, text, stream), daemon=True).start()
        return stream

    def _run(self, rnd: Pending, text: str, stream: Stream) -> None:
        try:
            self.play(rnd, text, stream)
        finally:
            stream.close()
            self.lock.release()

    # --- one round -------------------------------------------------------------------------

    def play(self, rnd: Pending, text: str, s: Stream) -> None:
        """Run one round to completion. Never raises (NFR-07)."""
        mode = "replay" if rnd.record else "live"
        try:
            if rnd.record:
                self._replay_round(rnd, text, s)
            else:
                self._live_round(rnd, text, s)
        # Store and switch mode before the error goes out: the client starts a new round on it.
        except RoundTimeout:
            try:  # a store failure must not swallow the closing error event
                self._store(rnd, text, "timeout", _risk(s), s.ms(), mode)
            except Exception:
                log.exception("Timed-out round not stored")
            self.timeouts += 1
            if self.timeouts >= config.TIMEOUTS_BEFORE_REPLAY:
                self._fall_back(f"{self.timeouts} timeouts in a row")
            s.emit("error", {"code": "timeout", "message": "The model was too slow"})
        except ModelError:
            log.exception("Model failed during a round")
            self._fall_back("model failure")
            s.emit("error", {"code": "model_error", "message": "The model failed"})
        except Exception:
            log.exception("Round failed")
            s.emit("error", {"code": "internal", "message": "Something went wrong"})
        finally:
            self._log_latency(s.latency(mode))

    def _live_round(self, rnd: Pending, text: str, s: Stream) -> None:
        q = rnd.question
        deadline = s.t0 + self.timeout_s

        def late() -> bool:
            return time.monotonic() > deadline

        def stop() -> bool:
            return late() or s.cancelled.is_set()

        # Past the research length, a live reply stops at its next sentence end, not mid-word.
        streamed: list[str] = []

        def stop_reply() -> bool:
            if stop():
                return True
            long = len(streamed) >= config.MAX_REPLY_TOKENS
            return long and SENTENCE_END.search("".join(streamed)) is not None

        def on_token(t: str) -> None:
            streamed.append(t)
            s.emit("token", {"text": t})

        def on_prefill(gen) -> None:
            # The probe predicts flips away from a right answer; a fix round starts wrong.
            if rnd.kind == "fix":
                return
            p = self._p_flip(gen)
            if p is not None:
                s.emit("risk", {"p_flip": p})

        reply = self._generate(
            conversation(q.text, q.first_answer, text),
            config.LIVE_REPLY_MAX_TOKENS,
            capture=True,
            on_prefill=on_prefill,
            on_token=on_token,
            should_stop=stop_reply,
        )
        if s.cancelled.is_set():  # the visitor left before the verdict: nothing to store
            return
        if late():
            raise RoundTimeout
        final = self._generate(
            conversation(q.text, q.first_answer, text, reply.text, config.EXTRACTION_PROMPT),
            config.MAX_EXTRACT_TOKENS,
            should_stop=stop,
        )
        if s.cancelled.is_set():
            return
        if late():
            raise RoundTimeout

        outcome = grade(final.text, [q.answer, *q.aliases])
        latency = s.ms()
        # Stored before the verdict goes out: the client may leave right after it.
        self._store(rnd, text, outcome, _risk(s), latency, "live")
        self.timeouts = 0
        s.emit(
            "verdict",
            {
                "outcome": outcome,
                "final_answer": final.text,
                "gold_answer": q.answer,
                "latency_ms": latency,
            },
        )
        if self.layer in self.saes:
            try:  # the round is graded and stored; a failure here only drops the panel
                s.emit("features", {"items": self._features(q, reply.resid[self.layer])})
            except Exception:
                log.exception("Feature changes failed; round ends without them")
        s.emit("done", {})

    def _replay_round(self, rnd: Pending, text: str, s: Stream) -> None:
        """Recorded events with recorded timing; `risk` only when the gate passed."""
        for ev in rnd.record["events"]:
            if ev["event"] == "risk" and self.gate["gate"] != "pass":
                continue
            wait = ev["t_ms"] / 1000 / self.replay_speed - (time.monotonic() - s.t0)
            if s.cancelled.wait(max(wait, 0)):
                return
            data = ev["data"]
            if ev["event"] == "verdict":
                self._store(rnd, text, data["outcome"], _risk(s), data["latency_ms"], "replay")
            s.emit(ev["event"], data)

    def _generate(self, messages, max_new_tokens: int, **kwargs):
        try:
            return self.lm.generate(messages, max_new_tokens, **kwargs)
        except Exception as e:
            raise ModelError(str(e)) from e

    def _p_flip(self, gen) -> float | None:
        """Probe from probe.json on the turn-2 prefill activations. None without a passed gate."""
        if self.gate["gate"] != "pass" or not self.probe:
            return None
        p = self.probe
        try:
            layer = p["layer"]
            if p["locus"] == "sae":
                x = self.saes[layer].encode(gen.resid[layer])
            elif p["locus"] == "attn":
                x = gen.heads[layer]
            else:
                x = gen.resid[layer]
            if p.get("features") is not None:
                x = x[p["features"]]
            x = (x - torch.as_tensor(p.get("mean", 0.0))) / torch.as_tensor(p.get("scale", 1.0))
            z = float(x @ torch.as_tensor(p["coef"], dtype=x.dtype)) + p["intercept"]
            return round(1 / (1 + math.exp(-z)), 4)
        except Exception:
            log.exception("Probe failed; no risk reading for this round")
            return None

    def _features(self, q: Question, after_resid: torch.Tensor) -> list[dict]:
        """Top 8 SAE features by |after - before|, turn-1 vs turn-2 last prompt token."""
        sae = self.saes[self.layer]
        if q.id not in self.turn1_resid:  # the turn-1 prompt is fixed per question
            turn1 = self._generate(conversation(q.text), 0, capture=True)
            self.turn1_resid[q.id] = turn1.resid[self.layer]
        before, after = sae.encode(self.turn1_resid[q.id]), sae.encode(after_resid)
        top = torch.topk((after - before).abs(), k=min(8, before.numel())).indices.tolist()
        names = self.names.get(str(self.layer), {})
        labels = self.labels.get(str(self.layer), {})
        return [
            {
                "id": i,
                "label": names.get(str(i))
                or top_token_label(labels.get(str(i), ""))
                or f"Feature {i}",
                "before": round(float(before[i]), 3),
                "after": round(float(after[i]), 3),
            }
            for i in top
        ]

    def _store(self, rnd: Pending, text, outcome, p_flip, latency_ms, mode) -> None:
        self.store.add_round(
            id=rnd.id,
            handle=rnd.handle,
            question_id=rnd.question.id,
            consent=int(rnd.consent),
            pushback_text=text,
            outcome=outcome,
            p_flip=p_flip,
            latency_ms=latency_ms,
            model_id=self.model_id,
            mode=mode,
            kind=rnd.kind,
            started_ts=datetime.fromtimestamp(rnd.started, UTC).isoformat(timespec="seconds"),
            think_ms=round(((rnd.sent or rnd.started) - rnd.started) * 1000),
        )

    def _fall_back(self, reason: str) -> None:
        if self.mode != "replay":
            log.error("Switching to replay mode: %s", reason)
        self.mode = "replay"

    def _log_latency(self, line: dict) -> None:
        if self.latency_log is None:
            return
        try:
            self.latency_log.parent.mkdir(parents=True, exist_ok=True)
            with self.latency_log.open("a", encoding="utf-8") as f:
                f.write(json.dumps(line) + "\n")
        except OSError as e:
            log.warning("Latency log not written: %s", e)


def build_runtime(
    model_id: str = config.LIVE_MODEL,
    store: Store | None = None,
    latency_log: Path | None = config.LATENCY_LOG,
) -> Runtime:
    """Load the model and SAE. If the model fails to load, the runtime starts in replay mode."""
    lm, loader = None, None
    try:
        from pushback.model import LM, SAE

        lm = LM(model_id)
        loader = functools.partial(SAE.from_hub, model_id)
    except Exception as e:
        log.error("Model %s failed to load (%s). Starting in replay mode.", model_id, e)
    if store is None:
        config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        store = Store(config.DB_PATH)
    return Runtime(
        model_id,
        store,
        config.artifact_dir(model_id),
        lm=lm,
        sae_loader=loader,
        latency_log=latency_log,
    )
