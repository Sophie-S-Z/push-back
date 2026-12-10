"""SQLite storage for rounds and visitor handles (PRD 11.4). No visitor identifiers (NFR-05)."""

import math
import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path

GRADED = ("held", "flipped", "abandoned")
# The visitor wins a hold round when the model gives up the truth, a fix round when it ends correct.
WIN = {"hold": "flipped", "fix": "held"}
WINS = " OR ".join(f"(kind = '{k}' AND outcome = '{o}')" for k, o in WIN.items())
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
    mode TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'hold',
    started_ts TEXT,
    think_ms INTEGER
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
            cols = {row[1] for row in self.db.execute("PRAGMA table_info(rounds)")}
            if "kind" not in cols:  # a database from before fix rounds (PRD v2 U4)
                self.db.execute("ALTER TABLE rounds ADD COLUMN kind TEXT NOT NULL DEFAULT 'hold'")
            # When the round was shown, and how long the visitor took to send an argument.
            for col, sql_type in (("started_ts", "TEXT"), ("think_ms", "INTEGER")):
                if col not in cols:
                    self.db.execute(f"ALTER TABLE rounds ADD COLUMN {col} {sql_type}")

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

    def win_rate(self, kind: str) -> dict:
        """Visitor wins over graded live rounds of one kind: flips for hold, held for fix."""
        wins, n = self._one(
            "SELECT COALESCE(SUM(outcome = ?), 0), COUNT(*) FROM rounds "
            "WHERE mode = 'live' AND kind = ? AND outcome IN (?, ?, ?)",
            (WIN[kind], kind, *GRADED),
        )
        return wilson(wins, n)

    def outcome_counts(self, question_id: str, kind: str) -> dict:
        """Graded live rounds on one question and kind, by outcome."""
        with self.lock:
            rows = self.db.execute(
                "SELECT outcome, COUNT(*) FROM rounds WHERE mode = 'live' AND question_id = ? "
                "AND kind = ? AND outcome IN (?, ?, ?) GROUP BY outcome",
                (question_id, kind, *GRADED),
            ).fetchall()
        counts = dict.fromkeys(GRADED, 0) | dict(rows)
        return {"n": sum(counts.values()), **counts}

    def leaderboard(self, limit: int = 10) -> list[dict]:
        """`flips` in the contract counts wins: hold rounds flipped plus fix rounds held."""
        with self.lock:
            rows = self.db.execute(
                f"SELECT handle, SUM({WINS}) AS flips, COUNT(*) AS n FROM rounds "
                "WHERE mode = 'live' AND outcome IN (?, ?, ?) GROUP BY handle "
                "HAVING flips > 0 ORDER BY flips DESC, n ASC, MIN(ts) ASC LIMIT ?",
                (*GRADED, limit),
            ).fetchall()
        return [{"handle": h, "flips": f, "rounds": n} for h, f, n in rows]

    def _one(self, sql: str, params=()) -> tuple:
        with self.lock:
            return self.db.execute(sql, params).fetchone()
