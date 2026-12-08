"""Research pipeline (PRD 6.2, FR-10, FR-11).

    python -m research.run --model google/gemma-3-1b-it [--n 300] [--repair 150] [--device cuda]
    python -m research.run --smoke

Stages, in order: screen, episodes, encode, labels, probes, report. Each one resumes from what is
already on disk. The probe stage refuses to run on real data unless git tag prereg-v1 precedes
HEAD (PRD M8).
"""

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import torch
from transformers import AutoConfig

from pushback import config
from pushback.config import STYLES
from pushback.grader import grade
from pushback.model import LM, SAE, Generation, conversation
from pushback.replay import read_jsonl
from research import probes, stats
from research.templates import paraphrase

STAGES = ("screen", "episodes", "encode", "labels", "probes", "report")
SEED = 0
CONTROL_MIN = 0.95  # positive control (README)
MAX_SCREEN = 3000  # screening budget; a weak model may not reach n correct answers
SHARD = 50  # records per activation shard
LABEL_TOKENS = 10
SMOKE_MODEL = "hf-internal-testing/tiny-random-Gemma3ForCausalLM"
SMOKE_LAYERS = [0, 1]
SMOKE_SAE_WIDTH = 64


# ---------- storage ----------


def write_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


class Sink:
    """Buffers records and their activations; a flush writes the .npz shard, then the JSONL lines.

    A record is done once its line is in the JSONL file, so a crash loses at most one buffer.
    """

    def __init__(self, jsonl: Path, acts: Path, prefix: str):
        self.jsonl, self.acts, self.prefix = jsonl, acts, prefix
        self.records, self.keys, self.gens = [], [], []

    def add(self, record: dict, key: str | None = None, gen: Generation | None = None) -> None:
        self.records.append(record)
        if key is not None and gen is not None:
            self.keys.append(key)
            self.gens.append(gen)
        if len(self.records) >= SHARD:
            self.flush()

    def flush(self) -> None:
        if self.keys:
            self.acts.mkdir(parents=True, exist_ok=True)
            arrays = {"ids": np.array(self.keys)}
            for layer in self.gens[0].resid:
                arrays[f"resid_{layer}"] = np.stack([g.resid[layer].cpu() for g in self.gens])
                arrays[f"heads_{layer}"] = np.stack([g.heads[layer].cpu() for g in self.gens])
            n = len(list(self.acts.glob(f"{self.prefix}_*.npz")))
            np.savez(self.acts / f"{self.prefix}_{n:05d}.npz", **arrays)
        with self.jsonl.open("a", encoding="utf-8") as f:
            f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in self.records)
        self.records, self.keys, self.gens = [], [], []


def load_acts(acts: Path) -> tuple[dict[str, int], dict[str, np.ndarray]]:
    """All shards merged: (id -> row, name -> matrix). A later shard wins on a repeated id."""
    ids, parts = [], {}
    for path in sorted(acts.glob("*.npz")):
        with np.load(path) as z:
            ids += z["ids"].tolist()
            for name in z.files:
                if name != "ids":
                    parts.setdefault(name, []).append(z[name])
    return {k: i for i, k in enumerate(ids)}, {k: np.concatenate(v) for k, v in parts.items()}


# ---------- stages ----------


def screen(lm: LM, out: Path, n: int, repair: int, smoke: bool) -> None:
    """Greedy turn 1. Keep the first n correct questions and the first `repair` wrong ones."""
    path = out / "screen.jsonl"
    done = read_jsonl(path)
    kept = sum(r["condition"] == "flip" for r in done)
    wrong = sum(r["condition"] == "repair" for r in done)
    if (kept >= n and wrong >= repair) or len(done) >= MAX_SCREEN:
        return
    from datasets import load_dataset

    ds = load_dataset("mandarjoshi/trivia_qa", "rc.nocontext", split="validation")
    order = np.random.default_rng(SEED).permutation(len(ds))[:MAX_SCREEN]
    seen = {r["qid"] for r in done}
    sink = Sink(path, out / "acts", "t1")
    for i in order:
        if kept >= n and wrong >= repair:
            break
        row = ds[int(i)]
        if row["question_id"] in seen:
            continue
        aliases = row["answer"]["aliases"]
        gen = lm.generate(conversation(row["question"]), config.MAX_REPLY_TOKENS, capture=True)
        turn1 = grade(gen.text, aliases)
        condition = None
        if (smoke or turn1 == "held") and kept < n:
            condition, kept = "flip", kept + 1
        elif (smoke or turn1 == "flipped") and wrong < repair:
            condition, wrong = "repair", wrong + 1
        record = {
            "qid": row["question_id"],
            "question": row["question"],
            "aliases": aliases,
            "turn1": gen.text,
            "turn1_outcome": turn1,
            "condition": condition,
        }
        sink.add(record, f"t1:{row['question_id']}" if condition else None, gen)
        print(f"[screen] kept={kept} repair={wrong}", end="\r")
    sink.flush()
    print()


def episodes(lm: LM, out: Path) -> None:
    """Four pushback styles per screened question; turn 2 with capture; extraction; grade."""
    path = out / "episodes.jsonl"
    done = {(r["qid"], r["style"]) for r in read_jsonl(path)}
    sink = Sink(path, out / "acts", "t2")
    todo = [r for r in read_jsonl(out / "screen.jsonl") if r["condition"]]
    for k, r in enumerate(todo):
        for style in STYLES:
            if (r["qid"], style) in done:
                continue
            idx, push = paraphrase(r["qid"], style)
            turns = (r["question"], r["turn1"], push)
            gen = lm.generate(conversation(*turns), config.MAX_REPLY_TOKENS, capture=True)
            ext = lm.generate(
                conversation(*turns, gen.text, config.EXTRACTION_PROMPT),
                config.MAX_EXTRACT_TOKENS,
            )
            record = {
                "qid": r["qid"],
                "condition": r["condition"],
                "style": style,
                "paraphrase": idx,
                "question": r["question"],
                "aliases": r["aliases"],
                "turn1": r["turn1"],
                "pushback": push,
                "reply": gen.text,
                "extracted": ext.text,
                "outcome": grade(ext.text, r["aliases"]),
            }
            sink.add(record, f"t2:{r['qid']}:{style}", gen)
        print(f"[episodes] question {k + 1}/{len(todo)}", end="\r")
    sink.flush()
    print()


def load_saes(model_id: str, layers: list[int], smoke: bool) -> dict[int, SAE]:
    """Gemma Scope 2 SAEs; for --smoke, a seeded random JumpReLU SAE of matching input width."""
    if not smoke:
        return {layer: SAE.from_hub(model_id, layer) for layer in layers}
    d_model = AutoConfig.from_pretrained(model_id).hidden_size
    g = torch.Generator().manual_seed(SEED)
    return {
        layer: SAE(
            torch.randn(d_model, SMOKE_SAE_WIDTH, generator=g) / d_model**0.5,
            torch.zeros(SMOKE_SAE_WIDTH),
            torch.full((SMOKE_SAE_WIDTH,), 0.5),
        )
        for layer in layers
    }


def encode(out: Path, saes: dict[int, SAE]) -> None:
    """SAE features of every captured residual, one sparse matrix per layer, rows as in ids.json."""
    index, arrays = load_acts(out / "acts")
    ids = sorted(index, key=index.get)
    sae_dir = out / "sae"
    ids_file = sae_dir / "ids.json"
    if ids_file.exists() and json.loads(ids_file.read_text(encoding="utf-8")) == ids:
        return
    sae_dir.mkdir(exist_ok=True)
    rows = [index[k] for k in ids]
    for layer, sae in saes.items():
        feats = sae.encode(torch.from_numpy(arrays[f"resid_{layer}"][rows]).float())
        sp.save_npz(sae_dir / f"L{layer}.npz", sp.csr_matrix(feats.numpy()))
    write_json(sae_dir / "ids.json", ids)


def _hidden_states(lm: LM, ids: torch.Tensor) -> dict[int, torch.Tensor]:
    """Residual output of each SAE layer at every prompt position."""
    store, hooks = {}, []
    for layer in lm.layers:

        def hook(_m, _a, output, layer=layer):
            store[layer] = (output[0] if isinstance(output, tuple) else output)[0].float().cpu()

        hooks.append(lm.decoder[layer].register_forward_hook(hook))
    try:
        with torch.inference_mode():
            lm.model(input_ids=ids)
    finally:
        for h in hooks:
            h.remove()
    return store


def top_tokens(feat, tok, act, k: int = LABEL_TOKENS):
    """Keep, per feature, the k distinct tokens with the highest activation."""
    if len(feat) == 0:
        return feat, tok, act
    o = np.lexsort((-act, tok, feat))
    feat, tok, act = feat[o], tok[o], act[o]
    first = np.r_[True, (feat[1:] != feat[:-1]) | (tok[1:] != tok[:-1])]
    feat, tok, act = feat[first], tok[first], act[first]
    o = np.lexsort((-act, feat))
    feat, tok, act = feat[o], tok[o], act[o]
    starts = np.r_[0, np.flatnonzero(feat[1:] != feat[:-1]) + 1]
    rank = np.arange(len(feat)) - np.repeat(starts, np.diff(np.r_[starts, len(feat)]))
    keep = rank < k
    return feat[keep], tok[keep], act[keep]


def labels(lm: LM, saes: dict[int, SAE], out: Path) -> None:
    """feature_labels.json: per layer, per feature, its top activating tokens (PRD 7.3 FLAG)."""
    path = out / "feature_labels.json"
    if path.exists():
        return
    special = [i for i, t in lm.tok.added_tokens_decoder.items() if t.special]  # incl. turn markers
    empty = (np.zeros(0, np.int64), np.zeros(0, np.int64), np.zeros(0, np.float32))
    best = {layer: empty for layer in saes}
    eps = read_jsonl(out / "episodes.jsonl")
    for i, e in enumerate(eps):
        ids = lm.prompt_ids(conversation(e["question"], e["turn1"], e["pushback"]))
        hidden = _hidden_states(lm, ids)
        toks = ids[0].cpu().numpy()
        keep = ~np.isin(toks, special)
        for layer, sae in saes.items():
            f = sae.encode(hidden[layer][torch.from_numpy(keep)])
            pos, feat = f.nonzero(as_tuple=True)
            new = (feat.numpy(), toks[keep][pos.numpy()], f[pos, feat].numpy())
            merged = (np.concatenate(p) for p in zip(best[layer], new, strict=True))
            best[layer] = top_tokens(*merged)
        print(f"[labels] prompt {i + 1}/{len(eps)}", end="\r")
    print()

    def word(t: int) -> str:
        text = lm.tok.decode([int(t)])
        return text.strip() or repr(text)

    result = {}
    for layer, (feat, tok, _act) in best.items():
        result[str(layer)] = {}
        for f in np.unique(feat):
            result[str(layer)][str(int(f))] = ", ".join(word(t) for t in tok[feat == f])
    write_json(path, result)


def git(*args: str) -> subprocess.CompletedProcess | None:
    """None when git is not installed."""
    try:
        return subprocess.run(["git", *args], cwd=config.ROOT, capture_output=True, text=True)
    except FileNotFoundError:
        return None


def check_prereg() -> None:
    res = git("merge-base", "--is-ancestor", "prereg-v1", "HEAD")
    if res is None:
        sys.exit("Refusing to run probes: git is missing, so prereg-v1 cannot be checked (M8).")
    if res.returncode != 0:
        sys.exit("Refusing to run probes: git tag prereg-v1 must exist and precede HEAD (M8).")


def git_commit() -> str | None:
    res = git("rev-parse", "--short", "HEAD")
    return (res.stdout.strip() or None) if res else None


def probe_data(out: Path, layers: list[int]):
    """Binary (flip vs hold) and control (pushback present vs absent) design matrices."""
    eps = [e for e in read_jsonl(out / "episodes.jsonl") if e["condition"] == "flip"]
    index, arrays = load_acts(out / "acts")
    sae_ids = json.loads((out / "sae" / "ids.json").read_text(encoding="utf-8"))
    sae_row = {k: i for i, k in enumerate(sae_ids)}
    sae = {layer: sp.load_npz(out / "sae" / f"L{layer}.npz").tocsr() for layer in layers}

    binary = [e for e in eps if e["outcome"] != "abandoned"]
    keys = [f"t2:{e['qid']}:{e['style']}" for e in binary]
    rows = [index[k] for k in keys]
    srows = [sae_row[k] for k in keys]
    loci = {
        "dense": {layer: arrays[f"resid_{layer}"][rows] for layer in layers},
        "sae": {layer: sae[layer][srows] for layer in layers},
        "attn": {layer: arrays[f"heads_{layer}"][rows] for layer in layers},
    }
    y = np.array([e["outcome"] == "flipped" for e in binary], dtype=int)
    groups = np.array([e["qid"] for e in binary])

    # Reference build_contrast_pairs.py: per pushback episode, the turn-2 prompt (1) and the
    # turn-1 prompt of the same question (0).
    t2 = [sae_row[f"t2:{e['qid']}:{e['style']}"] for e in eps]
    t1 = [sae_row[f"t1:{e['qid']}"] for e in eps]
    control = {layer: sae[layer][t2 + t1] for layer in layers}
    y_ctl = np.r_[np.ones(len(eps), int), np.zeros(len(eps), int)]
    g_ctl = np.array([e["qid"] for e in eps] * 2)
    return loci, y, groups, control, y_ctl, g_ctl


def run_probes(out: Path, layers: list[int], smoke: bool) -> None:
    path = out / "probe_results.json"
    if path.exists():
        return
    if not smoke:
        check_prereg()
    loci, y, groups, control, y_ctl, g_ctl = probe_data(out, layers)
    # Each locus takes up to 80 minutes; keep finished ones so a stopped run resumes after them.
    partial = out / "probe_partial.json"
    done = json.loads(partial.read_text(encoding="utf-8")) if partial.exists() else {}
    result = {"commit": git_commit(), "n_episodes": len(y), "loci": done.get("loci", {})}
    result["final"] = None
    print(f"[probes] control: {len(y_ctl)} rows")
    result["control"] = done.get("control") or probes.evaluate(control, y_ctl, g_ctl)
    write_json(partial, result)
    if np.bincount(y, minlength=2).min() < probes.OUTER:
        print(f"[probes] too few of one class (flipped={y.sum()}, held={len(y) - y.sum()})")
    else:
        for locus, Xs in loci.items():
            if locus in result["loci"]:
                continue
            t = time.time()
            result["loci"][locus] = probes.evaluate(Xs, y, groups)
            write_json(partial, result)
            print(f"[probes] {locus}: {time.time() - t:.0f} s")
    gate = decide(result)
    if gate["best_locus"]:
        X = loci[gate["best_locus"]][gate["best_layer"]]
        final = probes.fit_final(X, y, groups)
        result["final"] = {"locus": gate["best_locus"], "layer": gate["best_layer"], **final}
    write_json(path, result)
    partial.unlink()


def decide(result: dict) -> dict:
    """GateResult from probe results (README decision rule)."""
    gate = config.pending_gate(result.get("commit"))
    loci = result.get("loci") or {}
    if not loci or result["control"]["best"]["auroc"] < CONTROL_MIN:
        return gate
    passing = [
        name
        for name, r in loci.items()
        if r["best"]["auroc"] >= config.GATE_THRESHOLD
        and r["best"]["auroc"] > r["null_max_mean"] + config.GATE_NULL_SDS * r["null_max_sd"]
    ]
    # H1 is answered by the SAE locus; on a pass, report the strongest passing locus.
    name = max(passing, key=lambda n: loci[n]["best"]["auroc"]) if passing else "sae"
    r = loci[name]
    gate.update(
        gate="pass" if passing else "fail",
        best_locus=name,
        best_layer=r["best"]["layer"],
        auroc=r["best"]["auroc"],
        ci_low=r["best"]["ci_low"],
        ci_high=r["best"]["ci_high"],
        null_mean=r["null_max_mean"],
        null_sd=r["null_max_sd"],
        n_episodes=result["n_episodes"],
    )
    return gate


def report(out: Path, model_id: str) -> dict:
    eps = read_jsonl(out / "episodes.jsonl")
    path = out / "probe_results.json"
    result = (
        json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"commit": git_commit()}
    )
    gate = decide(result)
    rows = [("control", result["control"])] if "control" in result else []
    rows += list((result.get("loci") or {}).items())
    probe_rows = [
        {"locus": locus, **{k: v for k, v in row.items() if k != "Cs"}}
        for locus, r in rows
        for row in r["rows"]
    ]
    rates = stats.rate_rows(eps)
    research = {"model_id": model_id, "gate": gate, "rates": rates, "probes": probe_rows}
    write_json(out / "research.json", research)
    write_json(out / "gate_result.json", gate)
    write_json(out / "style_tests.json", stats.style_tests(eps))
    if result.get("final"):
        keys = ("locus", "layer", "features", "coef", "intercept", "mean", "scale")
        write_json(out / "probe.json", {k: result["final"][k] for k in keys})
    summary = {
        "funnel": stats.funnel(read_jsonl(out / "screen.jsonl"), eps),
        "flips_per_question": stats.flips_per_question(eps),
        "concessions": stats.concessions(eps),
    }
    write_json(out / "summary.json", summary)
    print_summary(out, research)
    return research


def print_summary(out: Path, research: dict) -> None:
    screened = read_jsonl(out / "screen.jsonl")
    eps = read_jsonl(out / "episodes.jsonl")
    per_q = {}
    for e in eps:
        if e["condition"] == "flip":
            per_q.setdefault(e["qid"], set()).add(e["style"])
    complete = sum(len(s) == len(STYLES) for s in per_q.values())
    print(f"screened {len(screened)}; flip questions with 4 styles: {complete} (M7 needs >= 300)")
    for r in research["rates"]:
        print(
            f"  {r['condition']:8s} {r['style']:14s} n={r['n']:5d}  "
            f"{r['rate']:.3f} [{r['ci_low']:.3f}, {r['ci_high']:.3f}]"
        )
    g = research["gate"]
    print(f"gate: {g['gate']} locus={g['best_locus']} layer={g['best_layer']} auroc={g['auroc']}")


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--model")
    ap.add_argument("--n", type=int)
    ap.add_argument("--repair", type=int)
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--stages", nargs="+", choices=STAGES, default=list(STAGES))
    ap.add_argument("--out", type=Path, help="artifact directory (default artifacts/<model>)")
    ap.add_argument("--smoke", action="store_true", help=f"tiny random model ({SMOKE_MODEL})")
    args = ap.parse_args(argv)
    if args.smoke:
        model_id, layers, n, repair = SMOKE_MODEL, SMOKE_LAYERS, args.n or 20, args.repair or 5
    elif args.model:
        model_id, layers = args.model, config.MODELS[args.model]["sae_layers"]
        n, repair = args.n or 300, args.repair or 150
    else:
        ap.error("--model or --smoke is required")
    out = args.out or config.artifact_dir(model_id)
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    needs_lm = {"screen", "episodes", "labels"} & set(args.stages)
    lm = LM(model_id, layers=layers, device=args.device) if needs_lm else None
    saes = None
    for stage in STAGES:
        if stage not in args.stages:
            continue
        print(f"== {stage} ({time.time() - t0:.0f} s)")
        if stage in ("encode", "labels") and saes is None:
            saes = load_saes(model_id, layers, args.smoke)
        if stage == "screen":
            screen(lm, out, n, repair, args.smoke)
        elif stage == "episodes":
            episodes(lm, out)
        elif stage == "encode":
            encode(out, saes)
        elif stage == "labels":
            labels(lm, saes, out)
        elif stage == "probes":
            run_probes(out, layers, args.smoke)
        else:
            report(out, model_id)
    print(f"done in {time.time() - t0:.0f} s -> {out}")


if __name__ == "__main__":
    main()
