# Fair-day runbook

Columbia Undergraduate Data Science and AI Research Fair, Thursday December 10, 2026,
5:00 to 7:30 PM, Carleton Commons.

**To start the game:** double-click **Push Back** on the desktop (or `start-push-back.cmd` in
the repository). It builds the interface, starts the model server offline in a minimized window,
waits until it answers, and opens http://127.0.0.1:8000 full screen in Edge. Press F11 to leave
full screen. Close the minimized "Push Back server" window to stop.

The public link https://sophie-s-z.github.io/push-back-demo/ plays recorded rounds only. Use it
for the application form and for anyone who asks after the fair, not at the table.

Other commands run in PowerShell from the repository folder:

```powershell
cd C:\Users\Sophi\OneDrive\Desktop\Projects\push-back
```

## Once, while online (before December 9)

| Step | Command | Result |
|---|---|---|
| Install | `make setup` | Python and web dependencies |
| Models and SAEs | `uv run hf auth login`, then any command below downloads them once | Cached under `~/.cache/huggingface` |
| Benchmark | `make bench` | Tokens/s, time to first token, peak memory, live model advice |
| Screen questions | `uv run python -m pushback prepare` | `artifacts/<model>/turn1.json` |
| Record replay set | `uv run python -m pushback record --n 50` | `artifacts/<model>/replay.jsonl` |
| Build the interface | `make build` | `web/dist/` |

## Rehearsal (December 9): network off for 2.5 hours

1. Turn Wi-Fi off.
2. Delete or rename `~/.push-back/pushback.sqlite3` afterwards, so rehearsal rounds do not count.
3. Double-click **Push Back** on the desktop. Play rounds for the full 2.5 hours.
4. Watch `logs/latency.jsonl`: time to first token ≤ 4 s and time to verdict ≤ 25 s (M4, M5).

## At the table

| Key | Action |
|---|---|
| R | Back to the Attract screen at once |
| P | Switch between live model and recorded rounds |
| E | Evidence screen for judges (Esc closes) |
| C | Startup concept page (Esc closes) |

Keys do nothing while a visitor is typing. Press Esc first to leave the text field.

## When something goes wrong

| Symptom | What to do |
|---|---|
| Bottom rail says REPLAY and you did not press P | The model timed out 3 times or failed to load. Press P to try live again; replay rounds are a safe fallback. |
| "The model was too slow" appears often | Press P for replay. After the fair, check `logs/latency.jsonl`. |
| Page is blank or frozen | Ctrl+C in PowerShell, `make serve` again, reload the page. |
| Laptop is out of memory | Close other apps. Gemma 3 1B needs about 6 GB free. |
| Server will not start at all | Play the backup video (H7) and use the printed handout. |

## After the fair

- Rounds: `~/.push-back/pushback.sqlite3` (table `rounds`). Visitor text exists only for visitors
  who chose "Log my text".
