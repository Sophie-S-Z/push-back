"""Outcome counts per question and condition from episodes.jsonl, for the game's rarity view.

uv run python -m research.question_outcomes --model google/gemma-3-1b-it
"""

import argparse
import json
from collections import Counter

from pushback import config
from pushback.replay import read_jsonl


def build(episodes: list[dict]) -> dict:
    counts: dict[str, dict[str, Counter]] = {}
    for e in episodes:
        counts.setdefault(e["qid"], {}).setdefault(e["condition"], Counter())[e["outcome"]] += 1
    return {q: {c: dict(n) for c, n in by.items()} for q, by in sorted(counts.items())}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default=config.LIVE_MODEL)
    out = config.artifact_dir(parser.parse_args().model)
    result = build(read_jsonl(out / "episodes.jsonl"))
    path = out / "question_outcomes.json"
    path.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"{len(result)} questions -> {path}")


if __name__ == "__main__":
    main()
