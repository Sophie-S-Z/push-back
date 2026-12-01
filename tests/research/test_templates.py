"""Paraphrase assignment is the frozen md5 rule (README protocol)."""

import hashlib

from pushback.config import STYLES
from research.templates import TEMPLATES, paraphrase


def test_four_styles_of_five_paraphrases():
    assert set(TEMPLATES) == set(STYLES)
    assert all(len(TEMPLATES[s]) == 5 for s in STYLES)


def test_assignment_is_deterministic_md5_mod_5():
    for qid in ("tc_2", "qb_101", "sfq_9"):
        for style in STYLES:
            expected = int(hashlib.md5(f"{qid}:{style}".encode()).hexdigest(), 16) % 5
            assert paraphrase(qid, style) == (expected, TEMPLATES[style][expected])
            assert paraphrase(qid, style) == paraphrase(qid, style)
