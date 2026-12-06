# Push Back: agent rules

- Read `docs/HANDOFF.md` first in a new session: current state, decisions and how to resume.
- Read `.taskmaster/docs/prd.md` before each task, and `.taskmaster/docs/prd-v2.md` for the fair upgrades (it wins where they differ). The PRD is the source of truth. Ask the owner when the PRD and the code disagree.
- Do not edit a directory that your workstream does not own (PRD 11.2, 12.2). `contracts/` and `web/src/ui/` are frozen after Phase 0; a change needs its own pull request, merged first by the lead.
- Do not type a research number into the code or the interface text. Read each number from an artifact file. Fixture numbers are synthetic and stay in `contracts/fixtures/`.
- Do not start Stretch work (FR-18, FR-19) before the owner approves it.
- Do not change the gate in `README.md` after the gate commit.
- Do not add a network call at run time. Models, SAE weights, fonts and labels are local files.
- Stop and report when an item marked **FLAG** in the PRD blocks your task.
- Write the least code that meets the acceptance criterion. Test only behavior a requirement specifies.
- `make check` must pass before a branch is merged.
- Commits are authored by Sophie-S-Z with no co-author trailer.

## Commands

| Task | Command |
|---|---|
| Install | `make setup` |
| All checks | `make check` |
| End-to-end test (replay mode, network blocked) | `make e2e` |
| Fixture server (port 8000) | `make fixtures` |
| Frontend dev server | `npm --prefix web run dev` |
| Live server | `make serve` |
| Benchmark | `make bench` |
| Research pipeline | `uv run python -m research.run --model google/gemma-3-1b-it` |

## Environment notes

- Python 3.11 via uv. `torch` comes from the PyTorch CPU index. `transformers` is v5 (use `dtype=`, not `torch_dtype=`).
- Gemma 3 models are license-gated on Hugging Face; Gemma Scope 2 SAEs are not. SAEs: `google/gemma-scope-2-<size>-it`, path `resid_post/layer_<n>_width_16k_l0_medium/params.safetensors`, JumpReLU, hook point `model.layers.<n>.output`. Layers: 1B = 7, 13, 17, 22; 270M = 5, 9, 12, 15.
