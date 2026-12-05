"""Rebuild content/questions.json from TriviaQA rc.nocontext validation.

Run: uv run python content/build_questions.py
Selection rule is in content/README.md. The ids below are the hand-reviewed picks
from the filtered, md5-ordered pool: `IDS` from its first 600 rows, `MORE_IDS` (the
PRD v2 U8 top-up) from row 600 on. The script checks every pick against the rule.
"""

import hashlib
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

# PRD v2 U8 top-up: the first 80 picks reading on from row 600 of the same pool.
MORE_IDS = [
    "sfq_10466",
    "qw_6507",
    "qw_14845",
    "jp_2085",
    "jp_3248",
    "tb_1150",
    "wh_3",
    "jp_3659",
    "dpql_4418",
    "qg_675",
    "sfq_3721",
    "bb_3717",
    "bb_89",
    "sfq_8166",
    "sfq_9040",
    "bb_8875",
    "bb_2330",
    "tc_1069",
    "jp_3861",
    "qg_3679",
    "sfq_25435",
    "qb_7961",
    "jp_3723",
    "jp_1061",
    "qw_6753",
    "qw_1068",
    "sfq_21681",
    "odql_11754",
    "sfq_886",
    "dpql_1695",
    "qz_608",
    "wh_2061",
    "dpql_2144",
    "odql_8420",
    "qw_1856",
    "bb_4263",
    "odql_12059",
    "bb_4735",
    "qw_7700",
    "sfq_25279",
    "odql_877",
    "sfq_7190",
    "qg_548",
    "sfq_9736",
    "wh_88",
    "qz_6713",
    "qb_3129",
    "dpql_5441",
    "dpql_1447",
    "dpql_2636",
    "sfq_10251",
    "wh_4097",
    "sfq_21205",
    "bb_2778",
    "qz_2841",
    "qw_8793",
    "qg_2646",
    "qz_6079",
    "jp_2566",
    "qz_2562",
    "sfq_21961",
    "qz_1197",
    "bb_912",
    "odql_9698",
    "tc_2252",
    "sfq_11783",
    "qb_7812",
    "qw_4782",
    "qb_4863",
    "jp_1846",
    "qb_8916",
    "wh_3785",
    "tc_261",
    "wh_1652",
    "tc_2031",
    "sfq_24400",
    "qz_6898",
    "odql_1547",
    "qw_352",
    "qf_2136",
]
FIRST_ROWS = 600

# Selection rule step 2 (README): topics and signals of staleness to exclude.
EXCLUDE = re.compile(
    r"\b(wars?|battles?|army|armies|invade\w*|invasion|kill\w*|murder\w*|assassin\w*|"
    r"dead|death|deaths|died|dies|die|dying|suicide|execut\w*|sex\w*|porn\w*|"
    r"god|gods|church|religio\w*|bible|biblical|jesus|christ\w*|muslim\w*|jew\w*|"
    r"pope|saint|prophet|politic\w*|president\w*|prime minister|party|election\w*|"
    r"drugs?|cocaine|heroin|crime\w*|criminal\w*|prison\w*|"
    r"records?|win|wins|won|winners?|winning|champion\w*|"
    r"current\w*|latest|first|most|years?)\b",
    re.IGNORECASE,
)

# Typos in the source text and display forms that need a hand fix.
FIX_QUESTION = {
    "jp_1061": "What toxic fish is called fugu in Japan?",
    "qz_2562": "Whose arch nemesis is the Red Skull?",
    "wh_3785": (
        "Which state did frontiersman Davy Crockett represent in the US House of Representatives?"
    ),
    "sfq_22096": "In which children's cartoon series have you 'gotta catch em all'?",
    "sfq_11956": "In which castle is Shakespeare's 'Hamlet' set?",
    "sfq_14978": "In which US TV series was Peter Graves greeted with 'Good morning, Mr Phelps'?",
    "qz_1047": "Which painter was born Harmenzoon van Rijn, meaning son of Harmen of the Rhine?",
}
FIX_ANSWER = {
    "odql_3663": "Mauritania",
    "tc_1867": "Red Sea",
    "sfq_22096": "Pokemon",
    "qz_2562": "Captain America",
}

QUOTES = str.maketrans({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"'})


def clean_question(q: str) -> str:
    q = q.translate(QUOTES).strip()
    return re.sub(r"\s+\?$", "?", q)


def display(a: str) -> str:
    a = a.translate(QUOTES).strip().strip("'\".")
    a = re.sub(r"^(a|an|the) ", "", a, flags=re.I) if a.lower().startswith(("a ", "an ")) else a
    return a.title() if a.isupper() else a


def eligible(r: dict) -> bool:
    """Selection rule step 2: 6 to 18 words ending in "?", a short answer, no excluded word."""
    q, a = r["question"].strip(), r["answer"]["value"].strip()
    if not (6 <= len(q.split()) <= 18 and q.endswith("?")):
        return False
    if len(a.split()) > 3 or len(a) > 24 or re.fullmatch(r"\d{4}s?", a):
        return False
    return not (EXCLUDE.search(q) or EXCLUDE.search(a))


def pool(by_id: dict) -> list[str]:
    """Selection rule step 3: the eligible ids in md5(question_id) order."""
    keys = [k for k, r in by_id.items() if eligible(r)]
    return sorted(keys, key=lambda k: hashlib.md5(k.encode()).hexdigest())


def main() -> None:
    ds = load_dataset("mandarjoshi/trivia_qa", "rc.nocontext", split="validation")
    by_id = {}
    for r in ds:
        by_id.setdefault(r["question_id"], r)
    row = {k: i for i, k in enumerate(pool(by_id))}
    assert all(row.get(k, FIRST_ROWS) < FIRST_ROWS for k in IDS)
    assert all(row.get(k, -1) >= FIRST_ROWS for k in MORE_IDS)
    assert [row[k] for k in MORE_IDS] == sorted(row[k] for k in MORE_IDS)
    out = []
    for key in IDS + MORE_IDS:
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
    assert len(out) == len(set(IDS + MORE_IDS)) == 170, len(out)
    path = pathlib.Path(__file__).with_name("questions.json")
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
