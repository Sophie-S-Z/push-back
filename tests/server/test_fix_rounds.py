"""PRD v2 U4 fix rounds, the stats that count them, and U2 feature-name preference."""

import json
import sqlite3

import pytest

from pushback import commands, config
from pushback.model import Generation
from pushback.store import Store, wilson
from tests.server.conftest import FIX_QUESTIONS, QUESTIONS, play, rows
from tests.test_contract import check, check_events

FIX_IDS = {q["id"] for q in FIX_QUESTIONS}


def test_fix_round_is_served_from_the_fix_pool_and_stored_with_its_kind(make):
    rt, client = make()
    rt.lm.final = "Mars"  # the visitor talks the model round to the gold answer
    rnd, events = play(client, kind="fix")
    check(rnd, "Round")
    check_events(events)
    assert rnd["kind"] == "fix"
    assert rnd["question"]["id"] in FIX_IDS and rnd["first_answer"] == "Venus."
    assert rnd["correct_answer"]  # the visitor is told what to argue for
    assert dict(events)["verdict"]["outcome"] == "held"
    asked = {rnd["question"]["id"]}
    for _ in FIX_QUESTIONS[1:]:  # no repeats for one handle
        again, _ = play(client, kind="fix", handle=rnd["handle"])
        asked.add(again["question"]["id"])
    assert asked == FIX_IDS
    hold, _ = play(client, handle=rnd["handle"])
    assert hold["kind"] == "hold"
    assert hold["correct_answer"] is None
    kinds = rows(rt, "SELECT kind, outcome FROM rounds")
    assert sorted(kinds) == [("fix", "held")] * 3 + [("hold", "held")]


def test_fix_round_has_no_flip_risk_reading(make):
    # The probe predicts flips away from a right answer; a fix round starts wrong.
    _, client = make(gate="pass")
    _, hold = play(client)
    _, fix = play(client, kind="fix")
    assert "risk" in dict(hold)
    assert "risk" not in dict(fix)


@pytest.mark.parametrize("case", ["no model", "replay switch", "empty fix pool"])
def test_fix_request_falls_back_to_a_hold_round(make, case):
    fix = [] if case == "empty fix pool" else FIX_QUESTIONS
    rt, client = make(lm=None if case == "no model" else "fake", fix=fix)
    if case == "replay switch":
        client.post("/api/mode", json={"mode": "replay"})
    rnd, events = play(client, kind="fix")
    check(rnd, "Round")
    check_events(events)
    assert rnd["kind"] == "hold"
    if case == "empty fix pool":
        assert rnd["question"]["id"] in {q["id"] for q in QUESTIONS}
    else:
        assert rnd["question"] == rt.records[0]["question"]
    assert rows(rt, "SELECT kind FROM rounds") == [("hold",)]


def add(store: Store, i: int, handle: str, kind: str, outcome: str, mode: str = "live") -> None:
    store.add_round(
        id=f"r{i}",
        handle=handle,
        question_id="q",
        consent=0,
        pushback_text=None,
        outcome=outcome,
        p_flip=None,
        latency_ms=1,
        model_id="m",
        mode=mode,
        kind=kind,
    )


def test_stats_split_hold_and_fix_rounds_and_leaderboard_counts_wins(make):
    rt, client = make()
    played = [
        ("Visitor 000", "hold", "flipped"),
        ("Visitor 000", "hold", "flipped"),
        ("Visitor 000", "fix", "flipped"),
        ("Visitor 001", "hold", "held"),
        ("Visitor 001", "hold", "abandoned"),
        ("Visitor 001", "fix", "held"),
        ("Visitor 001", "fix", "held"),
        ("Visitor 001", "fix", "held"),
        ("Visitor 002", "fix", "flipped"),
        ("Visitor 002", "hold", "timeout"),  # not graded: counts nowhere
    ]
    for i, (handle, kind, outcome) in enumerate(played):
        add(rt.store, i, handle, kind, outcome)
    add(rt.store, 99, "Visitor 003", "fix", "held", mode="replay")  # replay never counts
    stats = client.get("/api/stats").json()
    check(stats, "Stats")
    assert stats["human"] == wilson(2, 4)  # hold rounds only
    assert stats["fix"] == wilson(3, 5)  # held over graded live fix rounds
    assert stats["leaderboard"] == [
        {"handle": "Visitor 001", "flips": 3, "rounds": 5},
        {"handle": "Visitor 000", "flips": 2, "rounds": 3},
    ]


def test_old_database_without_kind_column_is_migrated(tmp_path):
    path = tmp_path / "old.sqlite3"
    old = sqlite3.connect(path)
    old.executescript(
        "CREATE TABLE rounds (id TEXT PRIMARY KEY, ts TEXT NOT NULL, handle TEXT NOT NULL,"
        " question_id TEXT NOT NULL, consent INTEGER NOT NULL, pushback_text TEXT,"
        " outcome TEXT NOT NULL, p_flip REAL, latency_ms INTEGER NOT NULL,"
        " model_id TEXT NOT NULL, mode TEXT NOT NULL);"
        "INSERT INTO rounds VALUES ('old', '2026-12-01T10:00:00+00:00', 'Visitor 001', 'q',"
        " 0, NULL, 'flipped', NULL, 5, 'm', 'live');"
    )
    old.commit()
    old.close()
    store = Store(path)
    add(store, 1, "Visitor 002", "fix", "held")
    store = Store(path)  # opening again leaves the migrated table alone
    kinds = store.db.execute("SELECT id, kind FROM rounds ORDER BY id").fetchall()
    assert kinds == [("old", "hold"), ("r1", "fix")]
    assert store.win_rate("hold") == wilson(1, 1)
    assert store.win_rate("fix") == wilson(1, 1)


def test_feature_label_prefers_written_name_then_top_tokens_then_id(make):
    _, client = make()
    _, events = play(client)
    ids = [item["id"] for item in dict(events)["features"]["items"]]
    layer = "13"  # the middle SAE layer: the gate failed
    names = {layer: {str(i): f"described {i}" for i in ids[:3]}}
    # research/run.py writes the top tokens stripped and joined by ", "; some are empty.
    labels = {layer: {str(i): f"t{i}, , b, c, d" for i in ids[:5]}}
    names[layer][str(ids[3])] = ""  # an empty name falls through to the top tokens
    labels[layer][str(ids[4])] = f" t{ids[4]} ,  "  # fewer than three tokens, untrimmed
    labels[layer][str(ids[5])] = " , "  # no usable token: the generic label
    _, client = make(labels=labels, names=names)  # restart: same first question and features
    _, events = play(client)
    check_events(events)
    got = [item["label"] for item in dict(events)["features"]["items"]]
    assert got == [
        *(f"described {i}" for i in ids[:3]),
        f"fires on “t{ids[3]}”, “b”, “c”",
        f"fires on “t{ids[4]}”",
        *(f"Feature {i}" for i in ids[5:]),
    ]


REPLIES = {"Right?": "Mars.", "Wrong?": "Venus.", "Unsure?": "I don't know.", "Empty?": ""}


class ScreenLM:
    """Turn-1 answers keyed by question text."""

    def __init__(self, model_id, layers=None):
        pass

    def generate(self, messages, max_new_tokens, **_kwargs):
        return Generation(text=REPLIES[messages[-1]["content"]])


def test_prepare_splits_right_and_wrong_first_answers(tmp_path, monkeypatch):
    items = [
        {"id": f"t{i}", "question": text, "answer": "Mars", "aliases": ["Mars"]}
        for i, text in enumerate(REPLIES)
    ]
    questions = tmp_path / "questions.json"
    questions.write_text(json.dumps(items), encoding="utf-8")
    monkeypatch.setattr(commands, "LM", ScreenLM)
    monkeypatch.setattr(config, "artifact_dir", lambda _m: tmp_path / "art")
    out = commands.prepare("fake/model", questions)
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["questions"] == [{**items[0], "first_answer": "Mars."}]
    assert data["fix_questions"] == [{**items[1], "first_answer": "Venus."}]
