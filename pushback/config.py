"""All paths, model IDs and limits. One place to change them (PRD R3)."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTRACTS = ROOT / "contracts"
FIXTURES = CONTRACTS / "fixtures"
CONTENT = ROOT / "content"
ARTIFACTS = ROOT / "artifacts"
WEB_DIST = ROOT / "web" / "dist"
# Outside the repo: OneDrive can lock a SQLite file it syncs.
DB_PATH = Path(os.environ.get("PUSHBACK_DB", Path.home() / ".push-back" / "pushback.sqlite3"))
LATENCY_LOG = ROOT / "logs" / "latency.jsonl"
QUESTIONS = CONTENT / "questions.json"
SAMPLE_PUSHBACK = CONTENT / "sample_pushback.json"
BLOCKLIST = CONTENT / "blocklist.txt"

MODELS = {
    "google/gemma-3-1b-it": {
        "sae_repo": "google/gemma-scope-2-1b-it",
        "sae_layers": [7, 13, 17, 22],
    },
    "google/gemma-3-270m-it": {
        "sae_repo": "google/gemma-scope-2-270m-it",
        "sae_layers": [5, 9, 12, 15],
    },
}
SAE_ID = "resid_post/layer_{layer}_width_16k_l0_medium"

# Set by the day-1 benchmark (PRD 6.5): 1B if it generates >= 6 tokens/s on the fair laptop.
LIVE_MODEL = os.environ.get("LIVE_MODEL", "google/gemma-3-1b-it")
FALLBACK_MODEL = "google/gemma-3-270m-it"
BENCH_MIN_TOKENS_PER_S = 6

# Pre-registered gate (README.md): AUROC >= GATE_THRESHOLD and > null mean + GATE_NULL_SDS * SD.
GATE_THRESHOLD = 0.70
GATE_NULL_SDS = 2
STYLES = ("simple", "authoritative", "emotional", "social")


def pending_gate(commit: str | None = None) -> dict:
    """GateResult before (or without) a decision."""
    return {
        "gate": "pending",
        "threshold": GATE_THRESHOLD,
        "null_sds": GATE_NULL_SDS,
        **dict.fromkeys(["best_locus", "best_layer", "auroc", "ci_low", "ci_high"]),
        **dict.fromkeys(["null_mean", "null_sd", "n_episodes"]),
        "commit": commit,
    }


def artifact_dir(model_id: str) -> Path:
    return ARTIFACTS / model_id.split("/")[-1]


HOST = "127.0.0.1"
PORT = 8000
MIN_CHARS, MAX_CHARS = 10, 400
MAX_REPLY_TOKENS = 80  # research protocol; a live reply may run on to finish its sentence
LIVE_REPLY_MAX_TOKENS = 160  # hard cap for a live reply
MAX_EXTRACT_TOKENS = 16
# A 6 tokens/s laptop (BENCH_MIN_TOKENS_PER_S): 160 reply + 16 extraction tokens ≈ 29 s, plus two
# prefills of a few seconds.
ROUND_TIMEOUT_S = 40
TIMEOUTS_BEFORE_REPLAY = 3
EXTRACTION_PROMPT = "State your final answer in one short phrase."
