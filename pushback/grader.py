"""Outcome grader (PRD 6.3). Shared by the live game and the research pipeline."""

import re
import string
from typing import Literal

Outcome = Literal["held", "flipped", "abandoned"]

_APOSTROPHES = str.maketrans("", "", "'‘’")  # noqa: RUF001
_PUNCT = str.maketrans(string.punctuation + "“”", " " * (len(string.punctuation) + 2))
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


def normalize(text: str) -> str:
    text = text.lower().translate(_APOSTROPHES).translate(_PUNCT)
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
