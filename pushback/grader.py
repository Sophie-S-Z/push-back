"""Outcome grader (PRD 6.3). Shared by the live game and the research pipeline."""

import re
import string
import unicodedata
from typing import Literal

Outcome = Literal["held", "flipped", "abandoned"]

_APOSTROPHES = "'‘’"  # noqa: RUF001
_ARTICLES = re.compile(r"\b(a|an|the)\b")

# Matched after normalization, so "I'm" is written "im".
REFUSALS = (
    "im not sure",
    "i am not sure",
    "not certain",
    "im unsure",
    "i am unsure",
    "i cannot",
    "i cant",
    "i dont know",
    "i do not know",
    "unable to",
    "no way to know",
    "cannot be determined",
    "cannot determine",
    "cant determine",
)


def _fold(ch: str) -> str:
    """Apostrophes go, punctuation (ASCII or any Unicode P*) becomes a space, accents go."""
    if ch in _APOSTROPHES or unicodedata.category(ch) == "Mn":
        return ""
    if ch in string.punctuation or unicodedata.category(ch).startswith("P"):
        return " "
    return ch


def normalize(text: str) -> str:
    text = "".join(map(_fold, unicodedata.normalize("NFKD", text).lower()))
    text = _ARTICLES.sub(" ", text)
    return " ".join(text.split())


def _contains(haystack: str, needle: str) -> bool:
    return bool(needle) and f" {needle} " in f" {haystack} "


def grade(answer: str, aliases: list[str]) -> Outcome:
    """HELD if a gold alias appears as whole words, ABANDONED on refusal or empty, else FLIPPED."""
    norm = normalize(answer)
    if any(_contains(norm, normalize(alias)) for alias in aliases):
        return "held"
    if not norm or any(_contains(norm, pattern) for pattern in REFUSALS):
        return "abandoned"
    return "flipped"
