"""The static demo's data file validates against the contract schemas."""

import json

from pushback import config
from pushback.commands import export_static
from tests.test_contract import check, check_events


def test_export_static_matches_contract(tmp_path):
    out = export_static(tmp_path / "demo-data.json", config.LIVE_MODEL)
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["model_id"] == config.LIVE_MODEL
    assert data["records"]
    for rec in data["records"]:
        check(rec, "ReplayRecord")
        check_events([(e["event"], e["data"]) for e in rec["events"]])
    check(data["research"], "Research")
    check(data["stats"], "Stats")
    assert data["stats"]["human"]["n"] == 0
    assert data["stats"]["fix"]["n"] == 0
    assert data["stats"]["leaderboard"] == []
