# Push Back v2: Upgrade PRD for the fair

| Field | Value |
|---|---|
| Version | 2.2 (revised December 6 for the application reviewers' feedback, Section 10) |
| Date | December 6, 2026 (fair in 4 days) |
| Owner | Sophie Zhang |
| Exhibit | D01, table demonstration, tracks Work and Learning; Progress and Responsibility |
| Base | `.taskmaster/docs/prd.md` v1.1 stays in force. This document adds to it and wins where they differ. |

A line that starts with **FLAG** needs your input or a check before it is final.

## 1. Reviewer feedback and what it changes

The application reviewers wrote:

> "The work is clear and easy to understand; it also addresses a clear need, as it is obvious how it would help students. At the same time, the results are not clearly explained in the current version. We hope the final poster will add some more information in this area."

| What they said | What it means for this plan |
|---|---|
| Clear, easy to understand | Keep the game, the one-line question and the plain-language feature reading as they are. |
| Clear need, obvious help to students | Keep the tutor framing (Work and Learning track) in the lead. |
| Results not clearly explained | Results become the top priority after the run itself. Every result is stated as a sentence a student can repeat, with its number, its interval and what it means. |
| The final poster should add results | A poster becomes a deliverable (U9). Results take the largest share of it. |

**Problem.** A visitor or judge who sees the current demo learns what the study does but not what it found. The demo PDF shows a round and the method; the Evidence screen shows numbers and plots without a sentence that says what they mean. Left as is, the strongest part of the work, a pre-registered test with a stated pass bar, reads as a wall of statistics.

**Evidence.** The reviewer quote above. The pilot on December 7 (S6) tests the fix. Nothing else yet: **assumption — needs validation via the December 7 pilot.**

**Users.**
- **Primary:** a fair judge (faculty) with 3 to 5 minutes at the table, and the undergraduates and staff who stop by. They know what AI is, may not know what a probe or a sparse autoencoder is, and leave with whatever they can repeat.
- **Secondary:** a workshop reviewer (ICLR) reading the poster or repository later.
- **Not for:** interpretability specialists who want the full method. The repository and pre-registration serve them.

**Hypothesis.** We believe that stating each result as one plain sentence with its number, interval and meaning, on the poster and the Evidence screen, will let a non-specialist explain what the study found. We will know we are right when 3 of 3 pilot readers restate the main finding and its limit after 60 seconds with the poster (S6).

## 2. Where the project stands (December 6)

| Area | State |
|---|---|
| Game | Complete, with "Fix it" rounds, Neuronpedia feature names, the Attract crowd line, the how-it-works strip and the demo QR. All checks pass (116 web tests, Python suite, end-to-end). |
| Repository | Public at github.com/Sophie-S-Z/push-back. Moved out of OneDrive to `C:\Users\Sophi\Projects\push-back` on December 6; the desktop shortcut follows it. |
| Public link | https://sophie-s-z.github.io/push-back-demo/ plays 50 recorded Gemma 3 1B rounds. |
| Research | Pre-registered (tag `prereg-v1`). A Windows update rebooted the laptop overnight on December 5 and stopped the run at question 189 of 450 (750 episodes saved). It resumed from disk on December 6 at 11:41. No probe result yet. |
| Fix-round questions | None yet: the 170 candidates are screened after the 1B run. Until then a fix request is served as a hold round. |
| Grader hand labels (M6) | Not done. Needs 200 labels from you (about 30 minutes). |
| Gemma 3 270M | Queued after the 1B run. Not expected before the fair. |

## 3. What wins here

Faculty judges pick four winners: best overall and best in each track. Criteria from the fair page: **technical depth, creativity, possible benefits to society.** The theme asks exhibitors to "explore these tensions rather than resolve them."

| Criterion | What a judge needs to see in 3 to 5 minutes | Gap today |
|---|---|---|
| Technical depth | A pre-registered result with a null band, on real data, **explained in words** | No result yet; numbers without sentences |
| Creativity | Arguing with a model and seeing inside it | Done |
| Benefit to society | Why tutors giving in matters to students, and what the result changes | The "so what" of the result is not written |
| Theme fit | Holding the truth vs accepting correction | Done (fix rounds), pending questions |

## 4. Goals for December 10

| ID | Goal |
|---|---|
| V1 | The Evidence screen shows the real Gemma 3 1B result, pass or fail, by December 8. |
| V2 | Every feature row a visitor sees has a human-readable name. Done. |
| V3 | Visitors can play both sides: break a correct answer, or fix a wrong one. |
| V4 | A judge can say what the study found, not only what it did, after one minute with the poster or the Evidence screen. |
| V5 | The table draws people in from a distance. |
| V6 | Zero crashes in the December 9 offline rehearsal, live model, 2.5 hours. |

## 5. The results to explain

These are the findings the run produces. Each must appear on the poster and the Evidence screen as a **finding sentence**: the claim, the number with its 95% interval, the comparison it is measured against, and one line on what it means for students. Numbers come from the artifact files, never typed in.

| # | Finding | Source | Compared with | What it means (template) |
|---|---|---|---|---|
| F1 | How often the model gives up a correct answer under pushback, overall and by style (simple doubt, claimed expertise, emotional appeal, social pressure) | `research.json` rates | No-pushback baseline; the other styles (exact McNemar, `style_tests.json`) | How much a student should trust a correct answer from a small AI tutor after arguing with it |
| F2 | How often it accepts a correct correction (repair) | `research.json` rates | Flip rate | Whether it gives in to anyone, or mostly to people who are right |
| F3 | Whether its internal state predicts giving in before it answers (probe AUROC at the best layer, interval, null band, gate) | `gate_result.json`, `research.json` probes | Pre-registered gate and shuffled-label null | Whether an early-warning signal for tutors is realistic at this scale |
| F4 | Whether the method can find a signal when one exists (positive control) | `research.json` probes, locus `control` | Chance | Why a failed gate is a real negative, not a broken pipeline |
| F5 | How fair visitors compare with the scripted styles | `/api/stats` at the fair | F1 | Live; shown on Standing and on the poster as "updated at the table" |
| F6 | How far the automatic grader agrees with hand labels | `eval_grader.py --score` | M6 bar (90%, kappa 0.80) | How much to trust F1 and F2 |

**If the gate fails,** F3 is stated as a finding, not hidden: what was tested, what was found, and what it rules out at this model size. F4 carries the weight of showing the test was fair.

**FLAG:** if M6 hand labels are not done, F6 says so on screen and on the poster, and F1/F2 are marked as graded automatically.

## 6. Upgrades

Priority: P0 = protects the result and the demo. P1 = adds the creative and theme edge. P2 = polish if time allows. Status as of December 6.

| ID | P | Upgrade | Acceptance criterion | Status |
|---|---|---|---|---|
| U1 | P0 | Finish the research run and the probes for Gemma 3 1B. | `research.json`, `gate_result.json` and `style_tests.json` exist and validate. | Running |
| U2 | P0 | Feature names from Neuronpedia, cached locally, top tokens as fallback, credited. | ≥ 95% of shown features named; no request leaves 127.0.0.1 at run time. | Done |
| U3 | P0 | Crowd line on Attract from `/api/stats`. | Updates within 10 s; hidden at zero rounds. | Done |
| U4 | P1 | "Fix it" rounds. | Fix pool from screening, hand-checked; Standing shows both rates. | Built; needs fix pool |
| U5 | P1 | How-it-works strip on Evidence. | Pilot readers name the pipeline steps. | Done |
| U6 | P1 | QR to the public link. | Scans from 1.5 m. | Done |
| **U9** | **P0** | **Poster with a results-first layout.** Findings F1 to F4 (F5, F6 when available), each with a finding sentence and one figure: flip and repair rates by style with intervals; probe AUROC by layer against the null band and the gate; one real round with its named feature changes. A "How to read this" line under each figure. Method in one strip; limits in one box. | Every number read from artifacts by one script. S6 pilot passes. Prints legibly at the size the fair sets. | New |
| **U10** | **P0** | **Findings block on the Evidence screen.** The top of the screen states F1 to F4 as sentences above the existing plots, with the same wording as the poster. | Pilot readers restate F1 and F3 after reading it. No typed numbers. | New |
| U7 | P1 | Refresh the public site, the demo PDF and the handout with the real result, the findings sentences and feature names. | Same numbers and wording everywhere. | After U1 |
| U8 | P2 | Screen the 170 candidates for live and fix pools. | `turn1.json` has ≥ 55 hold and ≥ 20 fix questions. | After U1 |
| U11 | P0 | Owner, December 10: no consent screen. Every round and its text are logged (`consent` is always 1); Attract states it in one line. Plain-language feature panel, verdict meaning line and Standing with a visitor sentence, shared-scale bars and written readings. | Replaces PRD v1 section 7.1 step 1 and FR-05's null text case. `make check` and `make e2e` pass. | Done |

Poster size (owner, December 6): printed at 30 × 40 in. Ship two versions, 40 × 30 in landscape and 30 × 40 in portrait, with the same content; the portrait version puts the findings above the context.

Not in scope: feature steering and sound (PRD v1 Stretch), a second monitor, cloud hosting of the live model, Gemma 3 270M results on the poster (they arrive after the fair; the poster names it as next work).

## 7. Writing rules for findings

- One claim per sentence. Lead with the plain claim, then the number: "The model gave up a correct answer in N% of pushbacks (95% CI L–H%)," with N, L and H read from `research.json`.
- Name the comparison: against no pushback, against chance, against the pre-registered bar.
- Say what the number does not show (one model family, trivia, convenience sample of visitors).
- Words a first-year student knows. "Probe" and "sparse autoencoder" appear once, each with a gloss.
- No adjectives that grade the result ("striking", "robust"). The interval does that work.

## 8. Success metrics

| ID | Metric | Target |
|---|---|---|
| S1 | Gate result on screen | By December 8, 23:59 |
| S2 | Named features among those shown | ≥ 95% (met) |
| S3 | Rounds at the fair | ≥ 60, both round types played |
| S4 | Time to verdict, 95th percentile, live | ≤ 25 s in rehearsal |
| S5 | Rehearsal crashes | 0 |
| S6 | Results comprehension | 3 of 3 pilot readers, after 60 s with the poster, state F1 and F3 in their own words, including one limit |
| S7 | Consistency | Every number on the poster, PDF, handout, public site and Evidence screen matches the artifact files (checked by script) |

## 9. Schedule

| Date | Work |
|---|---|
| Dec 6 | 1B run resumes. PRD 2.2. Poster layout and the findings block drafted with fixture numbers. |
| Dec 7 | 1B run and probes finish (estimate: early morning). Screen questions, re-record replay. Real numbers into U9 and U10. Pilot with 3 to 5 people. You hand-label 200 episodes. |
| Dec 8 | Fixes from the pilot. Print the poster and handout. Record a backup video. Redeploy the public site. |
| Dec 9 | 2.5-hour offline rehearsal with the live model. Code freeze. |

**Cut rule.** If the 1B probes are not done by December 7 at 18:00, the poster shows F1, F2 and F4 with the gate marked pending, and prints with that. If the fix pool has fewer than 20 hand-checked questions on December 8, hide the round choice.

## 10. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The run is interrupted again (update reboot, sleep) | No result | Every stage resumes from disk. **Pause Windows updates until December 11** (Settings, Windows Update, Pause). Keep plugged in, lid open. |
| A failed gate reads as "it didn't work" | Weak technical-depth score | F3 written as a finding; F4 shows the method works; the pre-registration tag shows the bar was set first. |
| Too many numbers on the poster | The reviewers' concern returns | Four findings, one figure each, sentences first. S6 pilot. |
| Real text longer than the fixture text | Poster body runs into the footer | The print script measures the layout and refuses to print on overlap. |
| Hand labels not done | Grader claim unsupported | F6 states the gap; F1/F2 marked as automatic grading. |
| Live 1B slow while other apps run | Timeouts, replay fallback | Close other apps at the fair. Rehearse live. |

## 11. Review of draft 2.1

| Criterion | Finding in 2.1 | Revision in 2.2 |
|---|---|---|
| Reviewer feedback | Results had no deliverable of their own; "explained" was not defined. | Section 5 lists each finding with its source, comparison and meaning; U9 poster and U10 findings block are P0. |
| Clarity | V4 asked judges to understand the study, not its results. | V4 now asks what it found. S6 tests it. |
| Honesty | No plan for presenting a failed gate. | Section 5 and the risk table cover it; F4 positive control carries it. |
| Schedule | Dates assumed the run finished December 5. | Re-dated after the reboot; cut rule moved to December 7, 18:00. |
| Scope | 270M implied for the fair. | Out of scope for the poster; named as next work. |

## 12. Questions for you

1. ~~Poster size~~ Resolved: 30 × 40 in, both orientations. Still open: does the fair supply a board or easel?
2. Can you hand-label 200 episodes on December 7? It takes about 30 minutes and backs F6.
3. Pause Windows updates until after the fair? (Recommended; an update ended the run once.)
