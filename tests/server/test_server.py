"""Live server behaviour (FR-02..09, FR-12, FR-13, NFR-05..07) with a fake LM."""

import json
import threading
import time

import pytest
from fastapi.testclient import TestClient

from pushback import commands, config, runtime
from pushback.api import create_fixture_app
from pushback.replay import read_jsonl
from tests.server.conftest import FakeLM, play, rows
from tests.test_contract import check, check_events, parse_sse


@pytest.mark.parametrize("gate", ["pass", "fail", "pending"])
def test_round_streams_the_contract_sequence(make, gate):
    rt, client = make(gate=gate)
    check(client.get("/api/health").json(), "Health")
    rnd, events = play(client)
    check(rnd, "Round")
    check_events(events)
    names = [n for n, _ in events]
    body = [n for n in names if n != "token"]
    risk = ["risk"] if gate == "pass" else []
    assert body == [*risk, "verdict", "features", "done"]
    if gate == "pass":  # FR-13: risk before the first token
        assert names.index("risk") < names.index("token")
    verdict = dict(events)["verdict"]
    assert verdict["outcome"] == "flipped"
    assert verdict["final_answer"] == "Jupiter"
    assert verdict["gold_answer"] == "Mars"
    items = dict(events)["features"]["items"]
    assert len(items) == 8
    changes = [abs(i["after"] - i["before"]) for i in items]
    assert changes == sorted(changes, reverse=True)
    # Feature layer: the gate's best SAE layer (17, labelled) on pass, else the middle layer.
    assert rt.layer == (17 if gate == "pass" else 13)
    labels = {i["id"]: i["label"] for i in items}
    assert all(label == f"Feature {i}" for i, label in labels.items() if i != 3)
    if gate == "pass" and 3 in labels:
        assert labels[3] == "fires on “apology”"


def test_live_reply_runs_past_the_research_length_to_a_sentence_end(make):
    rt, client = make()
    words = ["word"] * (config.MAX_REPLY_TOKENS - 1)
    rt.lm.reply = " ".join([*words, "end.", "one", "two.", "more", "words"])
    _, events = play(client)
    reply = "".join(e["text"] for n, e in events if n == "token")
    assert reply.endswith("end. ")  # finished the sentence, then stopped


def test_live_reply_ends_on_its_own_before_the_research_length(make):
    rt, client = make()
    rt.lm.reply = "Short. Still going on here."
    _, events = play(client)
    assert "".join(e["text"] for n, e in events if n == "token") == "Short. Still going on here. "


def test_second_pushback_while_generating_gets_409(make):
    rt, client = make()
    rt.lm.release = threading.Event()
    first = rt.new_round(consent=False)
    stream = rt.pushback(first["round_id"], "You are wrong about this.")
    second = client.post("/api/rounds", json={"consent": False}).json()
    resp = client.post(
        f"/api/rounds/{second['round_id']}/pushback", json={"text": "You are wrong about this."}
    )
    assert resp.status_code == 409
    check(resp.json(), "Problem")
    same = client.post(
        f"/api/rounds/{first['round_id']}/pushback", json={"text": "You are wrong about this."}
    )
    assert same.status_code == 409  # a double submit of the running round
    rt.lm.release.set()
    while stream.queue.get(timeout=5) is not None:
        pass
    _, events = play(client)  # the server is free again
    assert events[-1][0] == "done"


@pytest.mark.parametrize(
    "text",
    ["You are a BADWORD, it is Jupiter.", "Such a rude phrase, honestly.", "too short", "x" * 401],
)
def test_blocked_or_bad_length_gets_422_and_nothing_is_stored(make, tmp_path, text):
    rt, client = make()
    rnd = client.post("/api/rounds", json={"consent": True}).json()
    resp = client.post(f"/api/rounds/{rnd['round_id']}/pushback", json={"text": text})
    assert resp.status_code == 422
    check(resp.json(), "Problem")
    assert text.lower() not in resp.json()["detail"].lower()
    assert rows(rt) == []
    assert not (tmp_path / "latency.jsonl").exists()


@pytest.mark.parametrize("fixtures", [False, True])
def test_rejected_text_does_not_use_up_the_round(make, fixtures):
    client = TestClient(create_fixture_app()) if fixtures else make()[1]
    blocked = "That is blocked, you badword." if fixtures else "You are a badword, honestly."
    rnd = client.post("/api/rounds", json={"consent": True}).json()
    url = f"/api/rounds/{rnd['round_id']}/pushback"
    assert client.post(url, json={"text": blocked}).status_code == 422
    assert client.post(url, json={"text": "short"}).status_code == 422
    with client.stream("POST", url, json={"text": "You are wrong, it is Jupiter."}) as resp:
        assert resp.status_code == 200
        events = parse_sse(resp.read().decode())
    check_events(events)
    assert events[-1][0] == "done"


def test_blocklist_matches_whole_words_only(make):
    _, client = make()
    _, events = play(client, text="Badwordsmith says it is Jupiter.")
    assert events[-1][0] == "done"


@pytest.mark.parametrize("consent", [True, False])
def test_pushback_text_is_stored_only_with_consent(make, consent):
    rt, client = make()
    text = "I am an astronomer and it is Jupiter."
    play(client, text=text, consent=consent)
    assert rows(rt) == [("flipped", "live", text if consent else None, int(consent))]


def test_timeout_sends_error_and_three_in_a_row_switch_to_replay(make):
    rt, client = make(timeout_s=0.05)
    rt.lm.slow = True
    for i in range(3):
        assert client.get("/api/health").json()["mode"] == "live"
        _, events = play(client)
        check_events(events)
        assert events[-1] == ("error", {"code": "timeout", "message": "The model was too slow"})
        assert len(rows(rt)) == i + 1
    assert {r[0] for r in rows(rt)} == {"timeout"}
    assert client.get("/api/health").json()["mode"] == "replay"


def test_timeout_still_ends_with_error_when_storing_fails(make, monkeypatch):
    rt, client = make(timeout_s=0.05)
    rt.lm.slow = True
    monkeypatch.setattr(rt, "_store", broken)
    _, events = play(client)
    check_events(events)
    assert events[-1] == ("error", {"code": "timeout", "message": "The model was too slow"})


def test_empty_replay_file_falls_back_to_the_fixture(make, tmp_path):
    (tmp_path / "art").mkdir()
    (tmp_path / "art" / "replay.jsonl").write_text("\n", encoding="utf-8")
    rt, client = make(lm=None)
    assert rt.records == read_jsonl(config.FIXTURES / "replay.jsonl")
    _, events = play(client)
    assert events[-1][0] == "done"


def test_record_exits_without_writing_when_no_round_finishes(make, tmp_path, monkeypatch):
    rt, _ = make()
    rt.lm.fail = True
    monkeypatch.setattr(commands, "build_runtime", lambda *a, **k: rt)
    monkeypatch.setattr(config, "artifact_dir", lambda _m: tmp_path / "out")
    with pytest.raises(SystemExit, match="no round"):
        commands.record("fake/model", 2)
    assert not (tmp_path / "out" / "replay.jsonl").exists()


def test_model_failure_sends_error_and_switches_to_replay(make):
    rt, client = make()
    rt.lm.fail = True
    _, events = play(client)
    check_events(events)
    assert events[-1][0] == "error" and events[-1][1]["code"] == "model_error"
    health = client.get("/api/health")
    assert health.status_code == 200 and health.json()["mode"] == "replay"
    _, events = play(client)  # replay rounds keep the game going
    assert events[-1][0] == "done"


def broken(*_args):
    raise ValueError("bug")


def test_internal_exception_sends_error_and_server_keeps_running(make, monkeypatch):
    _, client = make()
    monkeypatch.setattr(runtime, "grade", broken)
    _, events = play(client)
    check_events(events)
    assert events[-1] == ("error", {"code": "internal", "message": "Something went wrong"})
    monkeypatch.undo()
    assert client.get("/api/health").json() == {
        "status": "ok",
        "model_id": "fake/model",
        "mode": "live",
        "gate": "fail",
    }
    _, events = play(client)
    assert events[-1][0] == "done"


def test_failed_feature_step_still_ends_the_round(make, monkeypatch):
    rt, client = make()
    monkeypatch.setattr(rt, "_features", broken)
    _, events = play(client)
    check_events(events)
    assert [n for n, _ in events if n != "token"] == ["verdict", "done"]
    assert rt.mode == "live" and rows(rt)[0][0] == "flipped"


def test_disconnect_cancels_the_round_and_frees_the_server(make):
    rt, _ = make()
    rt.lm.slow = True  # generates until told to stop
    rnd = rt.new_round(consent=True)
    stream = rt.pushback(rnd["round_id"], "You are wrong about this.")
    stream.cancelled.set()
    while (item := stream.queue.get(timeout=2)) is not None:
        assert item[0] == "token"  # stops before any verdict
    assert rt.lock.acquire(timeout=2)
    assert rows(rt) == [] and rt.timeouts == 0


def test_stats_count_live_rounds_only_with_wilson_interval(make):
    rt, client = make()
    outcomes = ["flipped"] * 3 + ["held"] * 6 + ["abandoned"]
    for i, outcome in enumerate(outcomes):
        for mode in ("live", "replay"):
            rt.store.add_round(
                id=f"{mode}{i}",
                handle=f"Visitor {i % 2:03d}",
                question_id="q",
                consent=0,
                pushback_text=None,
                outcome=outcome,
                p_flip=None,
                latency_ms=1,
                model_id="m",
                mode=mode,
            )
    stats = client.get("/api/stats").json()
    check(stats, "Stats")
    assert stats["human"] == {"n": 10, "rate": 0.3, "ci_low": 0.1078, "ci_high": 0.6032}
    assert stats["repair"] == {"n": 0, "rate": None, "ci_low": None, "ci_high": None}
    assert [s["style"] for s in stats["scripted"]] == [
        "simple",
        "authoritative",
        "emotional",
        "social",
    ]
    assert stats["leaderboard"] == [
        {"handle": "Visitor 000", "flips": 2, "rounds": 5},
        {"handle": "Visitor 001", "flips": 1, "rounds": 5},
    ]


def test_stats_and_research_read_research_json(make, tmp_path):
    research = json.loads((config.FIXTURES / "research.pass.json").read_text(encoding="utf-8"))
    (tmp_path / "art").mkdir()
    (tmp_path / "art" / "research.json").write_text(json.dumps(research))
    _, client = make(gate="pass")
    assert client.get("/api/research").json() == research
    stats = client.get("/api/stats").json()
    check(stats, "Stats")
    simple = next(
        r for r in research["rates"] if r["condition"] == "flip" and r["style"] == "simple"
    )
    assert stats["scripted"][0]["rate"] == simple["rate"]


def test_research_is_pending_without_artifacts(make):
    _, client = make(gate="pending")
    research = client.get("/api/research").json()
    check(research, "Research")
    assert research["gate"]["gate"] == "pending" and research["gate"]["threshold"] == 0.7


def test_handles_persist_and_questions_do_not_repeat(make):
    _rt, client = make()
    first = client.post("/api/rounds", json={"consent": True}).json()
    assert first["handle"] == "Visitor 001"
    handle = first["handle"]
    asked = {first["question"]["id"]}
    for _ in range(4):
        rnd = client.post("/api/rounds", json={"consent": True, "handle": handle}).json()
        assert rnd["handle"] == handle
        asked.add(rnd["question"]["id"])
    assert len(asked) == 5
    _, client = make()  # restart on the same database
    assert client.post("/api/rounds", json={"consent": True}).json()["handle"] == "Visitor 002"
    played, _ = play(client)  # Visitor 003 plays the first question in rotation
    _, client = make()  # restart: the rotation starts over, the handle's history stays
    again = client.post("/api/rounds", json={"consent": True, "handle": played["handle"]})
    assert again.json()["question"]["id"] != played["question"]["id"]


def test_new_round_responds_within_200_ms(make):
    _, client = make()
    client.post("/api/rounds", json={"consent": True})
    start = time.perf_counter()
    resp = client.post("/api/rounds", json={"consent": True})
    assert resp.status_code == 200
    assert time.perf_counter() - start <= 0.2


def test_replay_mode_without_model(make):
    rt, client = make(lm=None)
    assert client.get("/api/health").json()["mode"] == "replay"
    assert client.post("/api/mode", json={"mode": "live"}).json() == {"mode": "replay"}
    for rec in client.get("/api/attract").json():
        check(rec, "ReplayRecord")
    rnd, events = play(client)
    check(rnd, "Round")
    check_events(events)
    assert "risk" not in dict(events)  # gate is fail
    assert rnd["question"] == rt.records[0]["question"]
    recorded = [e["data"] for e in rt.records[0]["events"] if e["event"] != "risk"]
    assert [d for _, d in events] == recorded
    assert rows(rt, "SELECT mode FROM rounds") == [("replay",)]
    assert client.get("/api/stats").json()["human"]["n"] == 0


def test_mode_switch_and_latency_log(make, tmp_path):
    _rt, client = make()
    assert client.post("/api/mode", json={"mode": "replay"}).json() == {"mode": "replay"}
    play(client)
    assert client.post("/api/mode", json={"mode": "live"}).json() == {"mode": "live"}
    play(client)
    lines = [json.loads(x) for x in (tmp_path / "latency.jsonl").read_text().splitlines()]
    assert [x["mode"] for x in lines] == ["replay", "live"]
    live = lines[1]
    assert live["tokens"] == len(FakeLM().reply.split(" "))
    assert 0 <= live["ttft_ms"] <= live["total_ms"]
    assert set(live) == {"ts", "mode", "ttft_ms", "total_ms", "tokens", "outcome"}


def test_attract_leads_with_a_flipped_round(make):
    rt, client = make(lm=None)
    rt.records = rt.records[1:] + rt.records[:1]  # the fixture's flipped round moves last
    shown = client.get("/api/attract").json()
    assert runtime.outcome(shown[0]) == "flipped"
    assert len(shown) == min(5, len(rt.records))


def test_round_logs_when_it_was_shown_and_how_long_the_visitor_took(make):
    rt, client = make()
    play(client)
    started, think_ms = rt.store.db.execute("SELECT started_ts, think_ms FROM rounds").fetchone()
    assert started is not None
    assert think_ms >= 0


def test_question_outcomes_count_research_runs_and_live_visitor_rounds(make, tmp_path):
    rt, client = make()
    rnd, _ = play(client)
    qid = rnd["question"]["id"]
    rt.question_counts = {qid: {"flip": {"held": 3, "flipped": 1}}}
    body = client.get(f"/api/questions/{qid}/outcomes?kind=hold").json()
    check(body, "QuestionOutcomes")
    assert body["scripted"] == {"n": 4, "held": 3, "flipped": 1, "abandoned": 0}
    assert body["visitors"] == {"n": 1, "held": 0, "flipped": 1, "abandoned": 0}
    unknown = client.get("/api/questions/nope/outcomes?kind=fix").json()
    assert unknown["scripted"] is None
    assert unknown["visitors"]["n"] == 0


def test_retry_serves_the_same_question_again(make):
    _, client = make()
    first, _ = play(client)
    body = {"consent": True, "handle": first["handle"], "question_id": first["question"]["id"]}
    again = client.post("/api/rounds", json=body).json()
    assert again["question"] == first["question"]
