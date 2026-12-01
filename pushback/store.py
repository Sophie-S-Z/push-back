"""SQLite storage for rounds and visitor handles (PRD 11.4). No visitor identifiers (NFR-05)."""

import math
import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path

GRADED = ("held", "flipped", "abandoned")
Z95 = 1.959964

SCHEMA = """
CREATE TABLE IF NOT EXISTS rounds (
    id TEXT PRIMARY KEY,
    ts TEXT NOT NULL,
    handle TEXT NOT NULL,
    question_id TEXT NOT NULL,
    consent INTEGER NOT NULL,
    pushback_text TEXT,
    outcome TEXT NOT NULL,
    p_flip REAL,
    latency_ms INTEGER NOT NULL,
    model_id TEXT NOT NULL,
    mode TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visitors (n INTEGER PRIMARY KEY AUTOINCREMENT);
"""


def wilson(k: int, n: int) -> dict:
    """Rate with a Wilson 95% interval; nulls when n is 0."""
    if n == 0:
        return {"n": 0, "rate": None, "ci_low": None, "ci_high": None}
    p, z2 = k / n, Z95**2
    denom = 1 + z2 / n
    center = (p + z2 / (2 * n)) / denom
    half = Z95 * math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / denom
    return {
        "n": n,
        "rate": round(p, 4),
        "ci_low": round(max(0.0, center - half), 4),
        "ci_high": round(min(1.0, center + half), 4),
    }


class Store:
    def __init__(self, path: Path | str):
        self.db = sqlite3.connect(str(path), check_same_thread=False)
        self.lock = threading.Lock()
        with self.lock, self.db:
            self.db.executescript(SCHEMA)

    def new_handle(self) -> str:
        with self.lock, self.db:
            n = self.db.execute("INSERT INTO visitors DEFAULT VALUES").lastrowid
        return f"Visitor {n % 1000:03d}"

    def add_round(self, **row) -> None:
        row.setdefault("ts", datetime.now(UTC).isoformat(timespec="seconds"))
        if not row["consent"]:
            row["pushback_text"] = None
        cols = ", ".join(row)
        marks = ", ".join(f":{c}" for c in row)
        with self.lock, self.db:
            self.db.execute(f"INSERT INTO rounds ({cols}) VALUES ({marks})", row)

    def questions_for(self, handle: str) -> set[str]:
        with self.lock:
            rows = self.db.execute("SELECT question_id FROM rounds WHERE handle = ?", (handle,))
            return {q for (q,) in rows}

    def human_rate(self) -> dict:
        flips, n = self._one(
            "SELECT COALESCE(SUM(outcome = 'flipped'), 0), COUNT(*) FROM rounds "
            "WHERE mode = 'live' AND outcome IN (?, ?, ?)",
            GRADED,
        )
        return wilson(flips, n)

    def leaderboard(self, limit: int = 10) -> list[dict]:
        with self.lock:
            rows = self.db.execute(
                "SELECT handle, SUM(outcome = 'flipped') AS flips, COUNT(*) AS n FROM rounds "
                "WHERE mode = 'live' AND outcome IN (?, ?, ?) GROUP BY handle "
                "HAVING flips > 0 ORDER BY flips DESC, n ASC, MIN(ts) ASC LIMIT ?",
                (*GRADED, limit),
            ).fetchall()
        return [{"handle": h, "flips": f, "rounds": n} for h, f, n in rows]

    def _one(self, sql: str, params=()) -> tuple:
        with self.lock:
            return self.db.execute(sql, params).fetchone()
