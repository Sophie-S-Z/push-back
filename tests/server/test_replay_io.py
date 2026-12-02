"""read_jsonl keeps records whose strings contain Unicode line-break characters."""

import json

from pushback.replay import read_jsonl


def test_read_jsonl_keeps_strings_with_unicode_line_breaks(tmp_path):
    records = [{"alias": "a" + chr(0x85) + "b" + chr(0x2028) + "c"}, {"alias": "plain"}]
    path = tmp_path / "x.jsonl"
    lines = [json.dumps(r, ensure_ascii=False) + "\n" for r in records]
    path.write_text("".join(lines), encoding="utf-8")
    assert read_jsonl(path) == records
