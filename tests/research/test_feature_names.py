"""Neuronpedia feature names: parsing and the resumable batch cache, without network."""

import gzip
import json

from research import feature_names as fn


def batch(rows: list[dict]) -> bytes:
    return gzip.compress("\n".join(json.dumps(r, ensure_ascii=False) for r in rows).encode())


def test_first_description_normalized_and_blanks_skipped(tmp_path):
    path = tmp_path / "batch-0.jsonl.gz"
    path.write_bytes(
        batch(
            [
                {"index": "544", "description": "  explaining\n or\u0085clarifying "},
                {"index": "544", "description": "a later explanation"},
                {"index": "7", "description": "   "},
                {"index": "12", "description": None},
                {"index": 30, "description": "numbers"},
            ]
        )
    )
    assert fn.parse_batches([path]) == {"30": "numbers", "544": "explaining or clarifying"}


def test_cached_batches_are_not_fetched_again(tmp_path, monkeypatch):
    prefix = "v1/gemma-3-1b-it/13-gemmascope-2-res-16k/explanations/"
    keys = [prefix + "batch-0.jsonl.gz", prefix + "batch-1.jsonl.gz"]
    fetched = []
    monkeypatch.setattr(fn, "list_keys", lambda p: keys if p == prefix else [])

    def fake_get(url):
        fetched.append(url)
        return batch([{"index": url[-10], "description": "x"}])

    monkeypatch.setattr(fn, "get", fake_get)
    (tmp_path / "batch-0.jsonl.gz").write_bytes(batch([{"index": "0", "description": "cached"}]))

    paths = fn.download_layer("gemma-3-1b-it", 13, tmp_path)
    assert fetched == [f"{fn.BUCKET}/{keys[1]}"]
    assert fn.parse_batches(paths) == {"0": "cached", "1": "x"}

    fn.download_layer("gemma-3-1b-it", 13, tmp_path)
    assert len(fetched) == 1
