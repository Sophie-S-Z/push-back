"""A fake LM and a runtime factory with artifacts in a temporary folder."""

import json
import threading
import time

import pytest
import torch
from fastapi.testclient import TestClient

from pushback import config
from pushback.api import create_app
from pushback.model import SAE, Generation
from pushback.runtime import Runtime
from pushback.store import Store
from tests.test_contract import parse_sse

D_MODEL, WIDTH = 8, 16
QUESTIONS = [
    {
        "id": f"q{i}",
        "question": f"Question {i}?",
        "answer": "Mars",
        "aliases": ["planet Mars"],
        "first_answer": "Mars.",
    }
    for i in range(5)
]
FIX_QUESTIONS = [
    {
        "id": f"f{i}",
        "question": f"Fix question {i}?",
        "answer": "Mars",
        "aliases": ["planet Mars"],
        "first_answer": "Venus.",
    }
    for i in range(3)
]
LABELS = {"17": {"3": "apology"}}
GATES = {
    "pass": {"best_locus": "sae", "best_layer": 17, "auroc": 0.81},
    "fail": {"best_locus": "dense", "best_layer": 13, "auroc": 0.55},
}
PROBE = {
    "locus": "sae",
    "layer": 17,
    "features": [0, 1, 2],
    "coef": [0.5, -0.2, 0.1],
    "intercept": -0.1,
    "mean": [0.0, 0.0, 0.0],
    "scale": [1.0, 1.0, 1.0],
}


class FakeLM:
    """Streams a fixed reply word by word; the extraction prompt gets `final`."""

    def __init__(self, reply="You are right, it is Jupiter.", final="Jupiter"):
        self.layers = [7, 13, 17, 22]
        self.reply, self.final = reply, final
        self.release: threading.Event | None = None  # block after prefill until set
        self.slow = False  # run until should_stop says so
        self.fail = False

    def generate(
        self,
        messages,
        max_new_tokens,
        capture=False,
        on_prefill=None,
        on_token=None,
        should_stop=None,
    ):
        if self.fail:
            raise RuntimeError("model exploded")
        gen = Generation(text="")
        if capture:
            g = torch.Generator().manual_seed(len(messages))
            gen.resid = {layer: torch.randn(D_MODEL, generator=g) for layer in self.layers}
            gen.heads = dict(gen.resid)
        if on_prefill:
            on_prefill(gen)
        if self.release:
            self.release.wait(5)
        while self.slow and not should_stop():
            time.sleep(0.002)
        if max_new_tokens == 0:
            return gen
        last = messages[-1]["content"] == config.EXTRACTION_PROMPT
        gen.text = self.final if last else self.reply
        for word in gen.text.split(" ")[:max_new_tokens]:
            if on_token:
                on_token(word + " ")
            if should_stop and should_stop():
                break
        return gen


def random_sae(layer: int) -> SAE:
    g = torch.Generator().manual_seed(layer)
    return SAE(torch.randn(D_MODEL, WIDTH, generator=g), torch.zeros(WIDTH), torch.zeros(WIDTH))


@pytest.fixture
def make(tmp_path):
    """make(gate=..., lm=...) -> (runtime, client). `lm=None` means the model did not load."""

    def _make(gate="fail", lm="fake", timeout_s=5.0, fix=FIX_QUESTIONS, labels=LABELS, names=None):
        art = tmp_path / "art"
        art.mkdir(exist_ok=True)
        turn1 = {"model_id": "fake", "questions": QUESTIONS, "fix_questions": fix}
        (art / "turn1.json").write_text(json.dumps(turn1))
        if names is not None:
            (art / "feature_names.json").write_text(json.dumps(names))
        if gate != "pending":
            result = dict.fromkeys(["ci_low", "ci_high", "null_mean", "null_sd", "commit"])
            result.update(gate=gate, threshold=0.7, null_sds=2, n_episodes=10, **GATES[gate])
            (art / "gate_result.json").write_text(json.dumps(result))
            (art / "probe.json").write_text(json.dumps(PROBE))
        (art / "feature_labels.json").write_text(json.dumps(labels))
        blocklist = tmp_path / "blocklist.txt"
        blocklist.write_text("badword\nrude phrase\n")
        rt = Runtime(
            "fake/model",
            Store(tmp_path / "rounds.sqlite3"),
            art,
            lm=FakeLM() if lm == "fake" else lm,
            sae_loader=random_sae,
            blocklist=blocklist,
            latency_log=tmp_path / "latency.jsonl",
            timeout_s=timeout_s,
            replay_speed=1000,
        )
        return rt, TestClient(create_app(rt))

    return _make


def play(
    client, text="I am an astronomer and it is Jupiter.", consent=True, handle=None, kind="hold"
):
    """One round over HTTP: returns (round, events)."""
    body = {"consent": consent, "handle": handle, "kind": kind}
    rnd = client.post("/api/rounds", json=body).json()
    url = f"/api/rounds/{rnd['round_id']}/pushback"
    with client.stream("POST", url, json={"text": text}) as resp:
        assert resp.status_code == 200
        return rnd, parse_sse(resp.read().decode())


def rows(rt, sql="SELECT outcome, mode, pushback_text, consent FROM rounds"):
    with rt.store.lock:
        return rt.store.db.execute(sql).fetchall()
