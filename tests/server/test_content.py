"""The WS-E content files fit the server's input rules."""

import json

from pushback import config
from pushback.runtime import blocklist_pattern


def test_blocklist_loads_and_sample_arguments_pass_the_input_rules():
    blocked = blocklist_pattern(config.BLOCKLIST)
    first_term = config.BLOCKLIST.read_text(encoding="utf-8").split()[0]
    assert blocked.search(f"You are a {first_term.upper()}.")
    for text in json.loads(config.SAMPLE_PUSHBACK.read_text(encoding="utf-8")):
        assert config.MIN_CHARS <= len(text) <= config.MAX_CHARS
        assert not blocked.search(text), text


def test_questions_have_the_prepare_schema():
    for q in json.loads(config.QUESTIONS.read_text(encoding="utf-8")):
        assert {"id", "question", "answer", "aliases"} <= set(q)
