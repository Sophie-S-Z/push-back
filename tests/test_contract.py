"""Every fixture and every fixture-server response validates against contracts/openapi.yaml."""

import json

import pytest
import yaml
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

from pushback import config
from pushback.api import create_fixture_app

SPEC = yaml.safe_load((config.CONTRACTS / "openapi.yaml").read_text(encoding="utf-8"))
SSE_SCHEMAS = SPEC["x-sse-events"]


def check(instance, schema_name: str) -> None:
    schema = {"$ref": f"#/components/schemas/{schema_name}", "components": SPEC["components"]}
    Draft202012Validator(schema).validate(instance)


def check_events(events: list[tuple[str, dict]]) -> None:
    names = [name for name, _ in events]
    assert names[-1] in ("done", "error")
    if "error" in names:
        assert names.index("error") == len(names) - 1
    for name, data in events:
        check(data, SSE_SCHEMAS[name])


def parse_sse(body: str) -> list[tuple[str, dict]]:
    out = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        out.append((lines["event"], json.loads(lines["data"])))
    return out


def fixture(name):
    return json.loads((config.FIXTURES / name).read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    ("name", "schema"),
    [
        ("health.json", "Health"),
        ("round.json", "Round"),
        ("mode.json", "Mode"),
        ("stats.json", "Stats"),
        ("research.pass.json", "Research"),
        ("research.fail.json", "Research"),
        ("research.pending.json", "Research"),
    ],
)
def test_fixture_matches_schema(name, schema):
    check(fixture(name), schema)


def test_replay_fixture_records_and_events():
    lines = (config.FIXTURES / "replay.jsonl").read_text(encoding="utf-8").splitlines()
    for line in lines:
        rec = json.loads(line)
        check(rec, "ReplayRecord")
        check_events([(e["event"], e["data"]) for e in rec["events"]])
    check_events([(e["event"], e["data"]) for e in fixture("error.timeout.json")["events"]])


@pytest.mark.parametrize("gate", ["pass", "fail", "pending"])
def test_fixture_server_responses(gate):
    client = TestClient(create_fixture_app(gate))
    check(client.get("/api/health").json(), "Health")
    check(client.get("/api/stats").json(), "Stats")
    check(client.get("/api/research").json(), "Research")
    for rec in client.get("/api/attract").json():
        check(rec, "ReplayRecord")
    rnd = client.post("/api/rounds", json={"consent": True}).json()
    check(rnd, "Round")
    outcomes = client.get(f"/api/questions/{rnd['question']['id']}/outcomes?kind=hold").json()
    check(outcomes, "QuestionOutcomes")
    with client.stream(
        "POST",
        f"/api/rounds/{rnd['round_id']}/pushback",
        json={"text": "You are wrong about this."},
    ) as resp:
        events = parse_sse(resp.read().decode())
    check_events(events)
    assert ("risk" in [n for n, _ in events]) == (gate == "pass")


def test_fixture_server_rejects_bad_input():
    client = TestClient(create_fixture_app())
    rnd = client.post("/api/rounds", json={"consent": False}).json()
    url = f"/api/rounds/{rnd['round_id']}/pushback"
    assert client.post(url, json={"text": "short"}).status_code == 422
    assert client.post(url, json={"text": "x" * 401}).status_code == 422
