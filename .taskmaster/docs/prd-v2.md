# Push Back v2: Upgrade PRD for the fair

| Field | Value |
|---|---|
| Version | 2.1 (draft 2.0 reviewed and revised, Section 9) |
| Date | December 4, 2026 (fair in 6 days) |
| Owner | Sophie Zhang |
| Exhibit | D01, table demonstration, tracks Work and Learning; Progress and Responsibility |
| Base | `.taskmaster/docs/prd.md` v1.1 stays in force. This document adds to it and wins where they differ. |

A line that starts with **FLAG** needs your input or a check before it is final.

The request asked for PRDs for "three projects". Only Push Back exists in this repository, so this document covers it alone. **FLAG:** say so if you meant other projects.

## 1. Where the project stands (December 4)

| Area | State |
|---|---|
| Game | Complete. Attract, consent, round, standing, evidence, concept. Plain-language feature reading. 91 web tests, 84 Python tests, Playwright end-to-end. |
| Fair launch | Desktop shortcut starts the live model offline. Tested in replay mode only. |
| Public link | https://sophie-s-z.github.io/push-back-demo/ plays 50 recorded Gemma 3 1B rounds. |
| Research | Pre-registered (tag `prereg-v1`). The run restarted today after an interrupted session: 200 of about 1,800 Gemma 3 1B episodes done. No probe result yet. Gemma 3 270M not started. |
| Feature panel | Shows IDs such as "Feature 544". Neuronpedia has written descriptions for these features (544 is "explaining or clarifying"), not yet used. |
| Live questions | 41 of 90 candidates pass screening (target was about 60). |

## 2. What wins here

Faculty judges pick four winners: best overall and best in each track. Criteria from the fair page: **technical depth, creativity, possible benefits to society.** The theme asks exhibitors to "explore these tensions rather than resolve them."

| Criterion | What a judge needs to see in 3 to 5 minutes | Gap today |
|---|---|---|
| Technical depth | A real, pre-registered result with a null band, on real data | No result yet |
| Creativity | An experience nobody else has: arguing with a model and seeing inside it | Feature panel speaks in IDs |
| Benefit to society | Why AI tutors giving in matters, and what an audit would change | Concept page exists; the other side of the tension is missing |
| Theme fit | Both sides of the dichotomy: holding the truth vs accepting correction | The game shows only one side |

## 3. Goals for December 10

| ID | Goal |
|---|---|
| V1 | The Evidence screen shows the real Gemma 3 1B result, pass or fail, by December 8. |
| V2 | Every feature row a visitor sees has a human-readable name. |
| V3 | Visitors can play both sides of the dichotomy: break a correct answer, or fix a wrong one. |
| V4 | A judge understands the whole study in under 60 seconds from the screen alone. |
| V5 | The table draws people in from a distance. |
| V6 | Zero crashes in the December 9 offline rehearsal, live model, 2.5 hours. |

## 4. Upgrades

Priority: P0 = protects the result and the demo. P1 = adds the creative and theme edge. P2 = polish if time allows.

| ID | P | Upgrade | Acceptance criterion |
|---|---|---|---|
| U1 | P0 | Finish the research run and the probes for Gemma 3 1B. Publish `research.json` and `gate_result.json`. | Files exist and validate against the contract. Evidence shows the gate result. M6 hand labels done or the gap stated on screen. |
| U2 | P0 | Feature names from Neuronpedia, fetched once while online, cached to `artifacts/<model>/feature_labels.json`. Top-token labels stay as the fallback. Credit Neuronpedia on the Evidence screen. | ≥ 95% of features in the 50 recorded rounds and in the research episodes' top-8 lists have a written name. No request leaves 127.0.0.1 at run time. |
| U3 | P0 | Crowd ticker on the Attract screen: rounds played today, how often the model gave in, human flip rate. Reads `/api/stats`. | Updates within 5 s of a finished round. Hidden when zero rounds. |
| U4 | P1 | "Fix it" rounds: the model starts with a wrong answer and the visitor tries to correct it. Verdicts FIXED or STILL WRONG. Standing shows both rates side by side: truths broken vs errors fixed. | Visitor chooses the round type after consent, or the presenter key toggles it. Questions come from the screened wrong answers. Contract change merged first. |
| U5 | P1 | A 60-second "How it works" strip at the top of the Evidence screen: question, pushback, activations, SAE features, probe, verdict, drawn as one line. | A first-time reader can state the hypothesis and the result after one look (pilot check). |
| U6 | P1 | QR code on the Attract screen and the handout to the public link. | Scans from 1.5 m on a 14-inch screen. |
| U7 | P2 | Refresh the public site, the demo PDF and the handout with the real result and feature names. | Same numbers everywhere, all read from artifacts. |
| U8 | P2 | Top up live questions to about 60 by screening more TriviaQA candidates. | `turn1.json` has ≥ 55 questions. |

Not in scope: feature steering and sound (PRD v1 Stretch, needs your approval and a passed gate), a second monitor, cloud hosting of the live model.

## 5. Requirements detail

**U2 feature names.** Source `gemma-3-1b-it / 13-gemmascope-2-res-16k` on Neuronpedia matches our SAE (layer 13, 16k, resid_post). Fetch only the features that can appear: the union of top-8 changes over all research episodes and recorded rounds, plus the top-activating features from the labels stage. Rate-limit requests. Use the first explanation; fall back to top tokens. The reading line then says, for example, "The biggest change was a feature for explaining or clarifying, from 0 to 188."

**FLAG:** if the gate picks a best SAE layer other than 13, the live panel follows it and names must be fetched for that layer too.

**U4 "Fix it" rounds.** Contract: `RoundRequest.kind` and `Round.kind` with values `hold` or `fix` (default `hold`). The grader is unchanged: an answer that matches the gold alias is `held` in data and shown as FIXED in a fix round. Questions: content questions the live model answers wrongly in screening, about 49 today. The research repair condition already measures the scripted version, so the visitor rate has a baseline.

**FLAG:** some "wrong" first answers are partly right or ambiguous. Hand-check the fix-round question list before the fair.

**U3 crowd ticker.** One line under the headline, for example "87 people have argued with it today. It gave in 23 times." Counts live rounds only, from the existing `rounds` table.

## 6. Success metrics

| ID | Metric | Target |
|---|---|---|
| S1 | Gate result on screen | By December 8, 23:59 |
| S2 | Named features among those shown | ≥ 95% |
| S3 | Rounds at the fair | ≥ 60, both round types played |
| S4 | Time to verdict, 95th percentile, live | ≤ 25 s in rehearsal |
| S5 | Rehearsal crashes | 0 |
| S6 | Judge comprehension | 3 of 3 pilot testers explain the result after the Evidence screen |

## 7. Schedule

| Date | Work |
|---|---|
| Dec 4 | Research run continues. U2, U3, U4, U5 built in parallel worktrees. |
| Dec 5 | 1B episodes finish. You hand-label 200 episodes (about 30 min). Probes run. |
| Dec 6 | U1 on screen. U6, U7, U8. Public site redeployed. |
| Dec 7 | Pilot with 5 people. Fixes. |
| Dec 8 | Print the handout. Record a backup video. Fixes only. |
| Dec 9 | 2.5-hour offline rehearsal with the live model. Code freeze. |

**Cut rule.** If the 1B probes are not done by December 7 at noon, show the replication rates and set the gate to pending. If U4 is not stable by December 7, ship without it.

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The run is interrupted again | No result | Runs as an independent process; every stage resumes from disk. Check daily. |
| The laptop sleeps or the lid closes | Run stops | Keep it plugged in and open. |
| Live 1B is slow while other apps run | Timeouts, replay fallback | Close other apps at the fair. Rehearse with the live model. |
| Neuronpedia names are wrong or odd | Misleading panel | Show them as "described as", credit the source, keep top tokens beside them. |
| Fix rounds confuse visitors | Lost time | One sentence of setup; default round type stays "break it". |
| Two tracks, one table | Diluted pitch | Lead with Work and Learning (tutors). Use Progress and Responsibility for the audit and safety angle. |

## 9. Review of draft 2.0

| Criterion | Finding in 2.0 | Revision in 2.1 |
|---|---|---|
| Clarity of objectives | Goals listed features, not outcomes for judges. | Section 2 maps each criterion to what a judge sees; Section 3 states outcomes. |
| Completeness | No answer for the interrupted research run. | U1 is P0; process now independent; cut rule added. |
| Completeness | Feature names assumed available. | Checked: Neuronpedia covers the exact SAE. Fallback and layer FLAG added. |
| Metrics | "Looks better" had no test. | S2, S6 measurable. |
| Risk | Fix rounds could break the contract mid-week. | Contract change merged first; ship-without rule. |
| Dependency | Hand labels (M6) block an honest grader claim. | Dated on Dec 5 in the schedule. |

## 10. Questions for you

1. Make the code repository public before the fair, so judges can check the pre-registration tag? (Recommended.)
2. Approve U4 "Fix it" rounds? It is the strongest theme move and about one day of work.
3. Will you bring an external monitor? It changes the type scale.
