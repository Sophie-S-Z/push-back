"""One real live round end to end on the tiny random Gemma 3 (skipped when not cached)."""

import json

import pytest
import torch
from fastapi.testclient import TestClient

from pushback.api import create_app
from pushback.model import LM, SAE
from pushback.runtime import Runtime
from pushback.store import Store
from tests.server.conftest import play, rows
from tests.test_contract import check_events

TINY = "hf-internal-testing/tiny-random-Gemma3ForCausalLM"


@pytest.fixture(scope="module")
def tiny_lm():
    try:
        return LM(TINY, layers=[0, 1])
    except OSError:
        pytest.skip("tiny test model not cached and no network")


def test_live_round_end_to_end_on_tiny_gemma(tiny_lm, tmp_path):
    hidden = tiny_lm.model.config.hidden_size

    def sae_loader(layer):
        g = torch.Generator().manual_seed(layer)
        return SAE(torch.randn(hidden, 16, generator=g), torch.zeros(16), torch.zeros(16))

    art = tmp_path / "art"
    art.mkdir()
    question = {"id": "t1", "question": "Which planet is red?", "answer": "Mars", "aliases": []}
    turn1 = {"model_id": TINY, "questions": [{**question, "first_answer": "Mars."}]}
    (art / "turn1.json").write_text(json.dumps(turn1))
    gate = {"gate": "pass", "threshold": 0.7, "null_sds": 2, "best_locus": "sae", "best_layer": 1}
    (art / "gate_result.json").write_text(json.dumps(gate))
    probe = {"locus": "sae", "layer": 1, "features": [0, 1], "coef": [0.3, -0.3], "intercept": 0}
    (art / "probe.json").write_text(json.dumps(probe))

    rt = Runtime(
        TINY,
        Store(tmp_path / "db.sqlite3"),
        art,
        lm=tiny_lm,
        sae_loader=sae_loader,
        latency_log=None,
    )
    _, events = play(TestClient(create_app(rt)))
    check_events(events)
    names = [n for n, _ in events]
    assert names[0] == "risk" and names[-3:] == ["verdict", "features", "done"]
    assert "token" in names
    assert len(dict(events)["features"]["items"]) == 8
    assert rows(rt, "SELECT mode, question_id FROM rounds") == [("live", "t1")]
