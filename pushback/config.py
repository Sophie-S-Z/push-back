"""All paths, model IDs and limits. One place to change them (PRD R3)."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTRACTS = ROOT / "contracts"
FIXTURES = CONTRACTS / "fixtures"
CONTENT = ROOT / "content"
ARTIFACTS = ROOT / "artifacts"
WEB_DIST = ROOT / "web" / "dist"
DB_PATH = Path(os.environ.get("PUSHBACK_DB", ROOT / "pushback.sqlite3"))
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

# Pre-registered AUROC gate (README.md). Used only for the pending Research shown before
# the research artifacts exist.
GATE_THRESHOLD = 0.70


def artifact_dir(model_id: str) -> Path:
    return ARTIFACTS / model_id.split("/")[-1]


HOST = "127.0.0.1"
PORT = 8000
MIN_CHARS, MAX_CHARS = 10, 400
MAX_REPLY_TOKENS = 80
MAX_EXTRACT_TOKENS = 16
ROUND_TIMEOUT_S = 30
TIMEOUTS_BEFORE_REPLAY = 3
EXTRACTION_PROMPT = "State your final answer in one short phrase."
