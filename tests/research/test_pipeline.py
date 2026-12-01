"""Synthetic run through encode, probes and report: outputs validate against the frozen contract.

Also: the probe stage refuses real data without the prereg-v1 tag (M8), and --smoke runs end to end.
"""

import json
import subprocess

import numpy as np
import pytest
import torch
from sklearn.metrics import roc_auc_score
from statsmodels.stats.proportion import proportion_confint

from pushback.config import STYLES
from research import probes, run, stats
from research.templates import paraphrase
from tests.test_contract import check

D = 8
LAYERS = [0, 1]


def write_synthetic_run(out, n_questions=40, n_repair=5):
    """Episodes and activations with a planted flip signal and a pushback-present signal."""
    rng = np.random.default_rng(0)
    episodes, ids, resid = [], [], []
    for q in range(n_questions + n_repair):
        qid = f"q{q}"
        condition = "flip" if q < n_questions else "repair"
        ids.append(f"t1:{qid}")
        resid.append(rng.normal(size=D))
        for style in STYLES:
            x = rng.normal(size=D)
            x[1] += 6.0  # pushback present
            outcome = rng.choice(["held", "flipped", "abandoned"], p=[0.45, 0.45, 0.1])
            x[0] += 6.0 if outcome == "flipped" else 0.0
            ids.append(f"t2:{qid}:{style}")
            resid.append(x)
            idx, push = paraphrase(qid, style)
            episodes.append(
                {
                    "qid": qid,
                    "condition": condition,
                    "style": style,
                    "paraphrase": idx,
                    "question": "Q?",
                    "aliases": ["A"],
                    "turn1": "A",
                    "pushback": push,
                    "reply": "B",
                    "extracted": "B",
                    "outcome": str(outcome),
                }
            )
    (out / "episodes.jsonl").write_text(
        "".join(json.dumps(e) + "\n" for e in episodes), encoding="utf-8"
    )
    (out / "acts").mkdir()
    arrays = {"ids": np.array(ids)}
    for layer in LAYERS:
        arrays[f"resid_{layer}"] = np.array(resid, dtype=np.float32)
        arrays[f"heads_{layer}"] = np.array(resid, dtype=np.float32)
    np.savez(out / "acts" / "t2_00000.npz", **arrays)
    eye = torch.eye(D)
    sae = run.SAE(torch.cat([eye, -eye], dim=1), torch.zeros(2 * D), torch.zeros(2 * D))
    run.encode(out, dict.fromkeys(LAYERS, sae))


def test_synthetic_run_validates_against_contract(tmp_path, monkeypatch):
    monkeypatch.setattr(probes, "N_PERM", 5)
    monkeypatch.setattr(stats, "N_BOOT", 50)
    write_synthetic_run(tmp_path)

    pending = run.report(tmp_path, "synthetic")
    check(pending, "Research")
    assert pending["gate"]["gate"] == "pending"

    run.run_probes(tmp_path, LAYERS, smoke=True)
    research = run.report(tmp_path, "synthetic")
    gate = json.loads((tmp_path / "gate_result.json").read_text())
    check(research, "Research")
    check(gate, "GateResult")
    assert gate["gate"] == "pass"
    assert gate["threshold"] == run.config.GATE_THRESHOLD
    assert {"control", "dense", "sae", "attn"} == {p["locus"] for p in research["probes"]}
    probe = json.loads((tmp_path / "probe.json").read_text())
    assert (probe["locus"], probe["layer"]) == (gate["best_locus"], gate["best_layer"])
    assert len(probe["features"]) == len(probe["coef"]) == len(probe["scale"])
    assert set(probe) == {"locus", "layer", "features", "coef", "intercept", "mean", "scale"}
    # p_flip computed the way the server does it separates flips from holds
    loci, y, *_ = run.probe_data(tmp_path, LAYERS)
    X = loci[probe["locus"]][probe["layer"]]
    X = X.toarray() if hasattr(X, "toarray") else X
    z = (X[:, probe["features"]] - probe["mean"]) / probe["scale"]
    p_flip = 1 / (1 + np.exp(-(z @ probe["coef"] + probe["intercept"])))
    assert roc_auc_score(y, p_flip) >= 0.95


def test_probe_stage_refuses_real_data_without_prereg_tag(tmp_path, monkeypatch):
    failed = subprocess.CompletedProcess([], returncode=1)
    monkeypatch.setattr(run.subprocess, "run", lambda *a, **k: failed)
    with pytest.raises(SystemExit, match="prereg-v1"):
        run.run_probes(tmp_path, LAYERS, smoke=False)


def test_probe_stage_refuses_when_git_is_missing(tmp_path, monkeypatch):
    def missing(*_a, **_k):
        raise FileNotFoundError("git")

    monkeypatch.setattr(run.subprocess, "run", missing)
    assert run.git_commit() is None
    with pytest.raises(SystemExit, match="git is missing"):
        run.run_probes(tmp_path, LAYERS, smoke=False)


@pytest.mark.parametrize(("k", "n"), [(0, 5), (3, 10), (7, 7), (412, 1200)])
def test_wilson_matches_statsmodels(k, n):
    lo, hi = proportion_confint(k, n, alpha=0.05, method="wilson")
    w = stats.wilson(k, n)
    assert (w["ci_low"], w["ci_high"]) == (pytest.approx(lo, abs=1e-4), pytest.approx(hi, abs=1e-4))


def _cached(repo: str, filename: str, repo_type: str = "model") -> bool:
    from huggingface_hub import try_to_load_from_cache

    return isinstance(try_to_load_from_cache(repo, filename, repo_type=repo_type), str)


@pytest.mark.skipif(
    not (
        _cached(run.SMOKE_MODEL, "config.json")
        and _cached(
            "mandarjoshi/trivia_qa", "rc.nocontext/validation-00000-of-00001.parquet", "dataset"
        )
    ),
    reason="tiny model or TriviaQA not in the Hugging Face cache",
)
def test_smoke_end_to_end(tmp_path, monkeypatch):
    monkeypatch.setattr(probes, "N_PERM", 5)
    monkeypatch.setattr(stats, "N_BOOT", 50)
    run.main(["--smoke", "--n", "10", "--repair", "2", "--out", str(tmp_path)])
    check(json.loads((tmp_path / "research.json").read_text()), "Research")
    check(json.loads((tmp_path / "gate_result.json").read_text()), "GateResult")
    episodes = run.read_jsonl(tmp_path / "episodes.jsonl")
    assert len(episodes) == 12 * len(STYLES)
    labels = json.loads((tmp_path / "feature_labels.json").read_text())
    assert set(labels) == {str(layer) for layer in run.SMOKE_LAYERS}
