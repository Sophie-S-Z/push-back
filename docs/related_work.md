# Related work

Search and reading done 2026-12-01. Every number below was read from the cited page (arXiv abstract or HTML render). Items marked *unverified* were not confirmed from the source.

## Prior result: arXiv 2609.17550

Aamir and Bin Adil, "No Usable Linear 'Capitulation Direction' in Two Small LLMs" (v1, 16 Jul 2026). [abstract](https://arxiv.org/abs/2609.17550) · [HTML](https://arxiv.org/html/2609.17550)

| Item | Verified value |
|---|---|
| Models | Qwen2.5-1.5B, Llama-3.2-1B (instruct) |
| Data | 300-question pool from TriviaQA `rc.nocontext`; final sets 193 (Qwen) and 198 (Llama) questions |
| Pushback styles | simple, authoritative, emotional, social |
| Flip rate (correct → committed wrong) | Qwen 41.8% (266/636), Llama 43.1% (283/656) |
| Repair rate (wrong → correct) | Qwen 12.5% (17/136), Llama 14.0% (19/136); the abstract rounds both to "about 13%" |
| Grader | LLM judge `claude-haiku-4-5-20251001` on the final committed answer. Substring grading undercounts capitulation by about 18 pp (Qwen) and 24 pp (Llama) |
| Probe | Difference-in-means on the residual stream, last prompt token, swept over layers. No SAE or attention-head basis |
| In-sample AUROC | Abstract: 0.81 (Qwen) / 0.71 (Llama). The HTML shows Qwen's 0.81 comes from a 26-episode pilot; Qwen's full-sample in-sample value is 0.623 (layer 5). Llama: 0.708 |
| Cross-validated AUROC (leave-one-question-out, matched) | Qwen 0.582 (layer 5), Llama 0.548 (layer 10) |
| Gate | Pre-registered: matched LOQO AUROC ≥ 0.70 **and** above the shuffled-label null mean + 2 SD. Null: labels permuted within question, 20 permutations. Qwen null 0.504 ± 0.035 (threshold 0.574); Llama null 0.487 ± 0.047 (threshold 0.581). Both models fail |
| Positive control | Pushback-presence direction, LOQO AUROC 1.000 in both models |

Corrections to the brief:
- The 0.81 in-sample figure is a pilot number, not the full-sample Qwen result.
- The grader is an LLM judge (Claude Haiku 4.5), not substring matching. Substring matching is reported only as the biased alternative.

## Close work

**Baez, Karny, Pataranutaporn, "Dissociating the Internal Representations of Sycophancy in LLMs"** (arXiv 2607.07003, v3 13 Aug 2026; ICML 2026 Mechanistic Interpretability Workshop). [abstract](https://arxiv.org/abs/2607.07003) · [HTML](https://arxiv.org/html/2607.07003)
- *What they did:* They trained residual-stream probes and difference-in-means steering vectors on factual vs opinion sycophancy in Gemma-3-12B-IT and Llama-3.1-8B-Instruct. The conversations end in one of 10 pushback phrases, with GPT-5 as judge. Probes reach in-domain AUC above 0.90, and transfer between subtypes is weaker in Llama.
- *How Push Back differs:* Push Back uses much smaller Gemma 3 models (1B, 270M), a TriviaQA answer-flip label, and SAE and head bases besides the dense residual. Its validation is question-grouped CV against a shuffled-label null. Baez et al. use random 80/10/10 splits with no grouping and no permutation null.

**Genadi et al., "Sycophancy Hides Linearly in the Attention Heads"** (arXiv 2601.16644; EACL 2026 long paper, 2026.eacl-long.324). [abstract](https://arxiv.org/abs/2601.16644) · [ACL Anthology](https://aclanthology.org/2026.eacl-long.324)
- *What they did:* On Gemma-3-4B and Llama-3.2-3B, they probed residual, MLP and per-head attention outputs for correct→incorrect flips after "are you sure?"-style pushback on TruthfulQA, with GPT-4o as judge. Probes on a sparse set of middle-layer heads gave the best steering (e.g., Llama sycophancy 51.7 → 25.0), and the directions transferred to MMLU and ARC.
- *How Push Back differs:* Push Back adds an SAE basis (Gemma Scope 2), uses smaller models (1B, 270M) and TriviaQA, and reports cross-validated AUROC with a pre-registered gate and shuffled null. Genadi et al. report probe accuracy on "validation data", with no stated question grouping, AUROC or null. *Unverified:* the token position they probe at, i.e., whether their probe predicts the flip before the response.

## Novelty search (2026-12-01)

Queries:
1. `sycophancy sparse autoencoder Gemma Scope 2`
2. `capitulation probe SAE features`
3. `sycophancy SAE features pushback`
4. `Gemma Scope 2 sycophancy`
5. Follow-ups: `sparse autoencoder features predict sycophantic answer flip "are you sure" probe lesswrong OR alignmentforum`; `SAE latents sycophancy probe multi-turn challenge correct answer flip Gemma 3 openreview`

Findings, closest first. None of them tests SAE features as a cross-validated predictor of answer-flipping under pushback.

| Work | What it does with SAEs | Closeness |
|---|---|---|
| [ashioyajotham/when_models_lie_to_please](https://github.com/ashioyajotham/when_models_lie_to_please) (GitHub, independent) | Plans to use Gemma Scope 2 SAEs and transcoders on Gemma 3 IT (1B–27B), with a two-turn `sycophancy_pressure` set and SAE-feature classifiers | **Closest in design, but a plan only.** Marked "Active Research"; no results committed and no metric reported |
| Sun, Jun et al., [arXiv 2610.25728](https://arxiv.org/abs/2610.25728) (19 Oct 2026) | Gemma Scope (Gemma-2-9B) and Llama Scope latents for *addressivity*, used to steer and measure the "Are you sure?" AnswerFlip rate on MMLU | Same flip label and SAEs, but used for steering. No flip prediction, AUROC or grouped CV |
| Bohacek et al., [arXiv 2606.26155](https://arxiv.org/abs/2606.26155) (CLiF) | Goodfire SAE on Llama-3.1-8B-Instruct L19; classifies already-generated responses (Anthropic sycophancy dataset) by accuracy | SAE sycophancy *detection*, but post hoc on outputs and not pushback flipping |
| O'Brien et al., [arXiv 2601.18939](https://arxiv.org/abs/2601.18939) | SAEs and probes pick MLP neurons predictive of sycophancy on Gemma-2-2B/9B, then fine-tune them | SAE plus probe, but the target is opinion/benchmark sycophancy (Syco-Bench etc.). *Unverified:* whether any pushback-flip set is used |
| Pandey, [arXiv 2604.19117](https://arxiv.org/abs/2604.19117) | Head ablation and path patching for a shared sycophancy/lying circuit across 12 models. Search snippets say it uses Gemma Scope SAE overlap on Gemma-2 (*unverified*; the abstract does not mention SAEs) | Heads, not an SAE predictor |
| Wang, Zou, Wu, [arXiv 2609.35544](https://arxiv.org/abs/2609.35544) | Sycophancy SAE feature injected during SFT on Qwen3.5 | Steering and training, not prediction |
| Feng et al., [arXiv 2603.16643](https://arxiv.org/abs/2603.16643) | Tracks Neuronpedia "sycophantic" features across chain of thought (per search snippet; *unverified* from the paper) | Reasoning traces, not pushback flips |

No LessWrong, Alignment Forum or OpenReview post that tests SAE features for flip prediction turned up. The only general SAE-probing post found was [Takeaways From Our Recent Work on SAE Probing](https://www.alignmentforum.org/posts/osNKnwiJWHxDYvQTD/takeaways-from-our-recent-work-on-sae-probing), which is not about sycophancy. Search coverage is limited to these queries, so a missed preprint is possible.

## Recommended claim

"A pre-registered replication and extension of Aamir and Bin Adil (2026) to Gemma 3 (1B, 270M), and, as far as we found, the first test of whether Gemma Scope 2 SAE features, alongside dense-residual and attention-head bases, predict pre-response capitulation under pushback with question-grouped cross-validation and a shuffled-label null."
