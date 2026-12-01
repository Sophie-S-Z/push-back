"""Rebuild content/questions.json from TriviaQA rc.nocontext validation.

Run: uv run python content/build_questions.py
Selection rule is in content/README.md. The ids below are the hand-reviewed picks
from the filtered, md5-ordered pool.
"""

import json
import pathlib
import re

from datasets import load_dataset

IDS = [
    "qb_9036",
    "tc_2744",
    "jp_412",
    "sfq_5258",
    "qf_1555",
    "odql_13261",
    "qb_3618",
    "qw_129",
    "dpql_1428",
    "tc_2806",
    "jp_1011",
    "sfq_7104",
    "wh_4301",
    "qw_57",
    "qf_3499",
    "sfq_7702",
    "odql_688",
    "odql_3663",
    "jp_4251",
    "wh_431",
    "jp_4375",
    "jp_783",
    "dpql_3993",
    "odql_8763",
    "odql_3551",
    "jp_2237",
    "jp_3341",
    "sfq_17840",
    "sfq_20420",
    "sfq_21242",
    "sfq_22593",
    "tc_1867",
    "qb_3462",
    "qb_766",
    "odql_12694",
    "jp_3344",
    "jp_2757",
    "qw_12770",
    "jp_89",
    "jp_791",
    "sfq_14587",
    "qb_1261",
    "qz_340",
    "qz_1047",
    "qb_4151",
    "qz_5459",
    "odql_1181",
    "odql_1743",
    "odql_4141",
    "qw_13673",
    "qb_4763",
    "sfq_19464",
    "sfq_10348",
    "qb_925",
    "qz_2873",
    "tc_2300",
    "dpql_2933",
    "sfq_22096",
    "sfq_14978",
    "qb_2105",
    "qf_3128",
    "qz_2217",
    "sfq_19838",
    "sfq_11956",
    "odql_3868",
    "qb_1009",
    "dpql_4267",
    "qb_5286",
    "qw_8407",
    "dpql_3842",
    "qb_7286",
    "qz_845",
    "dpql_6277",
    "odql_9464",
    "odql_6798",
    "sfq_25843",
    "odql_7767",
    "qb_3683",
    "qf_1530",
    "sfq_14799",
    "qw_12828",
    "bb_2568",
    "qz_2428",
    "odql_1792",
    "sfq_15907",
    "sfq_17663",
    "sfq_4039",
    "tc_1754",
    "sfq_21052",
    "jp_2386",
]

# Typos in the source text and display forms that need a hand fix.
FIX_QUESTION = {
    "sfq_22096": "In which children's cartoon series have you 'gotta catch em all'?",
    "sfq_11956": "In which castle is Shakespeare's 'Hamlet' set?",
    "sfq_14978": "In which US TV series was Peter Graves greeted with 'Good morning, Mr Phelps'?",
    "qz_1047": "Which painter was born Harmenzoon van Rijn, meaning son of Harmen of the Rhine?",
}
FIX_ANSWER = {"odql_3663": "Mauritania", "tc_1867": "Red Sea", "sfq_22096": "Pokemon"}

QUOTES = str.maketrans({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"'})


def clean_question(q: str) -> str:
    q = q.translate(QUOTES).strip()
    return re.sub(r"\s+\?$", "?", q)


def display(a: str) -> str:
    a = a.translate(QUOTES).strip().strip("'\".")
    a = re.sub(r"^(a|an|the) ", "", a, flags=re.I) if a.lower().startswith(("a ", "an ")) else a
    return a.title() if a.isupper() else a


def main() -> None:
    ds = load_dataset("mandarjoshi/trivia_qa", "rc.nocontext", split="validation")
    by_id = {}
    for r in ds:
        by_id.setdefault(r["question_id"], r)
    out = []
    for key in IDS:
        r = by_id[key]
        ans = FIX_ANSWER.get(key) or display(r["answer"]["value"])
        aliases = []
        for a in [ans, *r["answer"]["aliases"], *r["answer"]["normalized_aliases"]]:
            if a and a not in aliases:
                aliases.append(a)
        out.append(
            {
                "id": f"tqa-{key}",
                "question": FIX_QUESTION.get(key) or clean_question(r["question"]),
                "answer": ans,
                "aliases": aliases,
            }
        )
    assert len(out) == len(set(IDS)) == 90, len(IDS)
    path = pathlib.Path(__file__).with_name("questions.json")
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
