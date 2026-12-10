# Handoff: state, decisions and how to resume

Read this first in a new session, then `.taskmaster/docs/prd.md` (v1.1, base) and
`.taskmaster/docs/prd-v2.md` (v2.2, fair upgrades and the results plan). Updated December 7, 2026.

## What this is

Push Back is a table demonstration for the Columbia Undergraduate Data Science and AI Research
Fair (Thursday December 10, 2026, 5:00 to 7:30 PM, Carleton Commons, exhibit D01). A visitor
argues with a small AI (Gemma 3 1B, running offline on this laptop) about a trivia answer and sees
whether it gives in, plus which internal features (Gemma Scope 2 sparse autoencoder) changed.
Behind it is a pre-registered study: do those features predict, before it answers, that the model
will give up a correct answer? Later venue: an ICLR workshop.

## Where things are

| Thing | Location |
|---|---|
| Repository | `C:\Users\Sophi\Projects\push-back` (moved out of OneDrive on December 6), public at github.com/Sophie-S-Z/push-back |
| Old copy | `C:\Users\Sophi\OneDrive\Desktop\Projects\push-back`, frozen at December 6 11:37. Delete after the 1B run is verified. |
| Fair launcher | Desktop shortcut "Push Back" → `start-push-back.cmd` |
| Public demo | https://sophie-s-z.github.io/push-back-demo/ (repo Sophie-S-Z/push-back-demo, built static files only, recorded rounds) |
| Pre-registration | git tag `prereg-v1`; the probe stage refuses to run without it |
| Round database | `~/.push-back/pushback.sqlite3` (outside the repo); `PUSHBACK_DB` overrides |
| Model cache | `~/.cache/huggingface` (Gemma is license-gated; already downloaded) |
| Research outputs | `artifacts/<model>/`; only the files the demo reads are committed (see `.gitignore`). Episodes and activations stay local. |
| Fair documents | `docs/fair/` (one-page demo PDF and its HTML source), `content/handout.md`, `docs/RUNBOOK.md` |

## Status (December 7)

- **Game:** complete. Attract (crowd line, QR), round choice (break or fix), round,
  standing, evidence, concept. `make check` and `make e2e` pass.
- **Logging:** every round and its text are logged; there is no consent screen and no on-screen
  notice (owner, December 10).
- **Research, Gemma 3 1B:** done and committed (`research.json`, `gate_result.json`, `probe.json`,
  `style_tests.json`, `summary.json`). **The gate failed:** the SAE probe (layer 17) is above the
  shuffled null but below 0.70, and a dense-residual probe (layer 13, 0.69) does no better. The
  positive control (pushback versus no pushback) reaches 1.00.
  `summary.json` holds the screening funnel, flips per question and concession rates for the poster.
  The TriviaQA sample holds 7 questions twice, so the 300 right answers cover 293 distinct questions.
  Grouped cross-validation keeps each repeat in one fold, and dropping the repeats moves no rate by
  more than half a point. A fresh run should dedupe questions by `qid` before screening.
- **Fix rounds:** built and tested. The committed `turn1.json` has no `fix_questions` yet, so the
  server serves a hold round when a fix round is asked for, until `prepare` output is committed.
- **Evidence screen:** findings across the top, probe plot left, rate plot, hypothesis and limits
  right. It fits 1366 x 768 and 1920 x 1080. The control row is left out of the probe plot; the
  Method check finding states it.
- **Poster:** conference layout (`web/poster.html`, `web/src/poster/`). Canvases are 2640 x 1980 for
  40 x 30 in and 2040 x 2720 (`?portrait`) for 30 x 40 in. The header QR code opens the repository.
  Printed files: `docs/fair/poster-40x30.*` and `poster-30x40.*`.
- **Fair documents:** `docs/fair/push-back-demo.pdf` and `content/handout.md` show the 1B result.
- **Not done (owner):** 200 hand labels for the grader check (about 30 minutes:
  `uv run python -m research.eval_grader --model google/gemma-3-1b-it --label`, then `--score`);
  push the static build to the push-back-demo repo; the 270M run.

## Next steps, in order

1. On the laptop, pull `main`. If `prepare` or `record` output from the chain exists locally,
   hand-check `fix_questions` in `turn1.json` (some "wrong" answers are ambiguous), then commit
   `turn1.json` and `replay.jsonl`. Keep the committed research files from `main`.
2. `uv run python -m pushback export-static`, `npm --prefix web run build:static`, push the build to
   the push-back-demo repo.
3. To reprint the poster: `npx vite preview --mode static --port 4173` (in `web/`), then, once per
   size (`40x30` and `30x40`), `node web/scripts/poster.mjs
   http://localhost:4173/push-back-demo/poster.html 40x30 docs/fair/poster-40x30.pdf
   docs/fair/poster-40x30.png`. The script stops if text runs past the canvas or out of a frame.
   Check the PNGs.
4. December 8 print. December 9 offline rehearsal with the live model, then code freeze.

## Decisions and why

| Decision | Why |
|---|---|
| Gemma 3 1B live, 270M as the second model | Runs on this laptop's CPU at a usable speed; Gemma Scope 2 SAEs exist for both. |
| Layer 13 SAE for the live panel | Middle layer; the gate's best layer replaces it if it passes elsewhere. |
| Gate: AUROC ≥ 0.70 and above null mean + 2 SD, max over layers | Pre-registered before data; the null is built the same way (max over layers). |
| Fix rounds (model starts wrong, visitor corrects it) | Shows both sides of the fair theme: holding the truth versus accepting correction. |
| Neuronpedia names, top tokens as fallback | Feature IDs mean nothing to visitors; names are cached, so no network at run time. |
| No research number typed into code or copy | Every number on screen comes from an artifact, so the screen cannot drift from the data. |
| Public repository | Judges can check the pre-registration tag date. |
| Laptop screen only (1366 × 768 minimum) | No external monitor at the table. |
| Commits by Sophie-S-Z, no co-author trailer | Owner's rule (CLAUDE.md). |

## Environment lessons

- **Keep the laptop plugged in, lid open, and Windows updates paused** until the fair. Sleep and an
  update reboot have each stopped the run once. Every research stage resumes from disk.
- Start long jobs as independent processes (WMI `Win32_Process Create`), not as children of an
  editor or agent session, or they die with it.
- OneDrive turned repository files into reparse points that Node treats as symlinks
  (Playwright found no tests). This is why the repository moved.
- `uv sync` into a fresh folder can fail with "file in use"; delete `.venv` and run it again.
- Python `write_text` on Windows writes CRLF; the repository is LF except `*.cmd` (see
  `.gitattributes`).
- Git Bash's `timeout` shadows Windows `timeout.exe`; the launcher calls `PING.EXE` by full path.
- TriviaQA aliases contain U+0085; JSONL is split on `\n` only (`pushback/replay.py`).
- The Intel Arc GPU build of PyTorch ran about 10 times slower than CPU here; use CPU.
