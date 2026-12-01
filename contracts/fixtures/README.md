# Fixtures

Synthetic data for building and testing against the contract in `../openapi.yaml`.
Every number here is invented (`model_id: fixture-synthetic`). No research result comes from this
folder; the real numbers come from `artifacts/<model>/`.

| File | Schema |
|---|---|
| `health.json` | `Health` |
| `round.json` | `Round` |
| `mode.json` | `Mode` |
| `stats.json` | `Stats` |
| `research.{pass,fail,pending}.json` | `Research`, one per gate mode (FR-14) |
| `replay.jsonl` | `ReplayRecord`, one line per round: flipped, held, abandoned |
| `error.timeout.json` | `{events}` of a round that times out |
