"""Human-readable SAE feature names from Neuronpedia (PRD v2 U2). An offline build step: the game
never makes this network call, it only reads the JSON file written here.

    python -m research.feature_names --model google/gemma-3-1b-it [--layers 7 13 17 22]

Source: Neuronpedia's public bulk export (S3 bucket `neuronpedia-datasets`), one source per layer,
`<model>/<layer>-gemmascope-2-res-16k`. Neuronpedia maps that source to Gemma Scope 2
`resid_post/layer_<n>_width_16k_l0_medium`, the SAE in config.SAE_ID. Downloaded batches are cached
under artifacts/<model>/neuronpedia/, so a rerun resumes. Output:
artifacts/<model>/feature_names.json as {"<layer>": {"<feature id>": "description"}}.
"""

import argparse
import gzip
import json
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from pushback import config

BUCKET = "https://neuronpedia-datasets.s3.us-east-1.amazonaws.com"
SOURCE = "{layer}-gemmascope-2-res-16k"
USER_AGENT = "push-back-research/0.1 (one-off offline build of SAE feature names)"
MIN_INTERVAL_S = 0.25  # at most 4 requests per second
RETRIES = 5
S3 = "{http://s3.amazonaws.com/doc/2006-03-01/}"

_last_request = 0.0


def get(url: str) -> bytes:
    """GET with rate limiting and exponential backoff on network errors, 429 and 5xx."""
    global _last_request
    for attempt in range(RETRIES):
        time.sleep(max(0.0, _last_request + MIN_INTERVAL_S - time.monotonic()))
        _last_request = time.monotonic()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if (e.code != 429 and e.code < 500) or attempt == RETRIES - 1:
                raise
        except urllib.error.URLError:
            if attempt == RETRIES - 1:
                raise
        time.sleep(2**attempt)
    raise AssertionError("unreachable")


def list_keys(prefix: str) -> list[str]:
    """All object keys under `prefix` (S3 ListObjectsV2, following continuation tokens)."""
    keys, token = [], None
    while True:
        query = {"list-type": "2", "prefix": prefix}
        if token:
            query["continuation-token"] = token
        root = ET.fromstring(get(f"{BUCKET}/?{urllib.parse.urlencode(query)}"))
        keys += [k.text for k in root.iter(f"{S3}Key")]
        token = root.findtext(f"{S3}NextContinuationToken")
        if not token:
            return keys


def download_layer(model_short: str, layer: int, cache: Path) -> list[Path]:
    """Explanation batches for one layer; a batch already in `cache` is not fetched again."""
    prefix = f"v1/{model_short}/{SOURCE.format(layer=layer)}/explanations/"
    keys = [k for k in list_keys(prefix) if k.endswith(".jsonl.gz")]
    if not keys:
        raise SystemExit(f"no Neuronpedia explanations under {prefix}")
    cache.mkdir(parents=True, exist_ok=True)
    paths = []
    for key in keys:
        path = cache / key.rsplit("/", 1)[-1]
        if not path.exists():
            tmp = path.with_suffix(".part")
            tmp.write_bytes(get(f"{BUCKET}/{key}"))
            tmp.replace(path)
        paths.append(path)
    return paths


def parse_batches(paths: list[Path]) -> dict[str, str]:
    """{feature id: first description}, whitespace-normalized; features without one are skipped."""
    names: dict[str, str] = {}
    for path in paths:
        # Split on "\n" only: JSON may hold unescaped U+2028 or U+0085 inside a string.
        for line in gzip.decompress(path.read_bytes()).decode("utf-8").split("\n"):
            if not line.strip():
                continue
            row = json.loads(line)
            text = " ".join((row.get("description") or "").split())
            if text:
                names.setdefault(str(int(row["index"])), text)
    return dict(sorted(names.items(), key=lambda kv: int(kv[0])))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--model", required=True, choices=sorted(config.MODELS))
    ap.add_argument("--layers", type=int, nargs="+")
    args = ap.parse_args()
    out_dir = config.artifact_dir(args.model)
    model_short = out_dir.name
    out = out_dir / "feature_names.json"
    names = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
    for layer in args.layers or config.MODELS[args.model]["sae_layers"]:
        paths = download_layer(model_short, layer, out_dir / "neuronpedia" / str(layer))
        names[str(layer)] = parse_batches(paths)
        print(f"layer {layer}: {len(names[str(layer)])} named features", flush=True)
    names = dict(sorted(names.items(), key=lambda kv: int(kv[0])))
    out.write_text(json.dumps(names, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
