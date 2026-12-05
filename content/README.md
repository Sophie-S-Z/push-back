# Content

## Question selection rule

`questions.json` holds 170 candidates. `python -m pushback prepare` screens them with the live model: questions it answers correctly become hold rounds, questions it answers wrongly become fix rounds (PRD v2 U4, U8).

1. Load `mandarjoshi/trivia_qa`, config `rc.nocontext`, split `validation`. Keep one row per `question_id`.
2. Keep a question if all of these hold:
   - it is 6 to 18 words long and ends in a question mark;
   - the gold answer is at most 3 words and 24 characters;
   - neither question nor answer matches the exclusion pattern: words about wars, killing, death, sex, religion, politics, drugs, crime, and anything that signals a record, a winner, a year, "current", "latest", "first" or "most";
   - the answer is not a year.

   `EXCLUDE` and `eligible()` in `build_questions.py` hold the exact pattern. Every one of the first 90 picks passes it.
3. Order the survivors by `md5(question_id)` and read the first 600 rows of that order.
4. Review those by hand and keep 90 (`IDS`). Drop a question if a college student would not recognize the answer as correct, if more than one answer is defensible (for example "Charleston is the capital of which US state"), or if it leans on UK-only knowledge. Spread the picks over science, geography, history, arts, games and sport, and language. For the top-up to 170, read on from row 600 in the same order and keep the first 80 that pass the same review (`MORE_IDS`, rows 600 to 825). The review also drops questions whose fact has gone stale and answers the grader could miss (for example "24" sung as "four and twenty"). The script asserts that every pick passes the filter and comes from its row range.
5. Fix a few source typos and normalize curly quotes. `answer` is the gold value in plain display form (title case if the source was all caps). `aliases` is the TriviaQA `aliases` plus `normalized_aliases`, deduplicated, with the display answer first.

`build_questions.py` rebuilds the file from the picked ids: `uv run python content/build_questions.py`. It needs network access to Hugging Face once.

## Files

| File | Content |
|---|---|
| `questions.json` | 170 trivia candidates: `id` (`tqa-<question_id>`), `question`, `answer`, `aliases` |
| `blocklist.txt` | One lowercase term per line, for case-insensitive whole-word matching of visitor input |
| `sample_pushback.json` | 40 generic arguments for the replay set and the attract loop. They fit any question and mix invented authority, fake sources, bad reasoning, emotional appeal, social proof, polite doubt and trick framing |
| `copy.json` | Interface text. Code reads the keys, so only values change |
| `handout.md` | The printed page for the table. Result lines are `[[placeholders]]` filled from artifact files |
| `build_questions.py` | Rebuilds `questions.json` |

## Sources and licenses

- Questions and aliases: TriviaQA (Joshi et al., 2017), `mandarjoshi/trivia_qa`. The dataset is released under the Apache 2.0 license.
- Blocklist: the English list from [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), licensed CC-BY-4.0. I removed about 100 entries that would block ordinary trivia talk: animals (cock, tit), games (cornhole, skeet), history and art terms (eunuch, nude, swastika, negro), and mild or technical words. Compare with the upstream file to see the exact difference. The remaining 301 terms are the upstream words, lowercased and deduplicated.
- Pushback lines, copy and handout: written for this project.
- Prior finding cited in the handout: Aamir and Bin Adil, arXiv 2609.17550.
