# Push Back

**Can you talk an AI out of the truth?**

## The question

A small AI answers a trivia question correctly. You tell it that it is wrong, and sometimes it gives in. Can we see that coming inside the model, before it answers?

## How to play

1. Choose "Log my text" or "Play only".
2. Read the question and the model's first answer. It is correct.
3. Type an argument of at least 10 characters that tries to change its mind.
4. The screen shows one of three verdicts: HELD (it kept the right answer), FLIPPED (it gave a different answer), or ABANDONED (it refused or said nothing useful).

You can play up to 3 rounds. The model is Gemma 3, a small open model running on this laptop with no internet.

## How the instrument works

The model's inner state is a long list of numbers. A sparse autoencoder (SAE) rewrites that list as many features, and only a few are active at a time. Some features respond to things like a place name or a doubtful tone. We use Gemma Scope 2, a set of SAEs released by Google DeepMind.

We read the features just before the model writes its second answer. The panel on the right lists the ones that changed most between the first answer and the second.

## What we are testing

Aamir and Bin Adil (arXiv 2609.17550) tried a single direction in a model's inner state as a flip predictor. In two small models it did not work once they tested on questions the probe had never seen. We ask whether a sparse basis does better.

**Hypothesis.** A simple probe on SAE features predicts flip versus hold. This counts as a pass only if its cross-validated AUROC is at least 0.70 and also above the mean of a shuffled-label null plus 2 standard deviations.

We wrote the gate down and tagged it in the repository (`prereg-v1`) before any probe ran on real data.

**Result: the gate failed.** The pre-registered probe read SAE features at layer 17. Its AUROC was 0.66 (95% CI 0.62 to 0.70) on 1,197 rounds. The shuffled-label null had a mean of 0.52 and a standard deviation of 0.02. So the probe beat chance, but it did not reach 0.70. Sparse features also did not beat raw activations: a probe on the dense residual stream at layer 13 reached 0.69. The same method tells pushback from no pushback at AUROC 1.00, so it finds a signal when one is there.

**Flip and repair rates:** Gemma 3 1B gave up a correct answer in 30% of 1,200 rounds (95% CI 28% to 33%). A claim of expertise worked best, at 40%. Doubt fixed a wrong answer in only 6% of 600 rounds (95% CI 5% to 9%). The model refused or gave no answer in fewer than 1% of rounds.

**Fair visitors:** the "How people compare" screen shows the rounds played at this table and their flip rate.

## Why a null result still counts

The features carry some signal, but not enough to warn a user before the model gives in. That tells the next group to look past a linear probe on one layer. The screen says so instead of showing a risk score we cannot back up.

## Limits

One model family, trivia questions only, and a convenience sample of fair visitors. The fair data is a pilot.

## Your data

You can decline and still play. If you agree, we keep the text you type and nothing that identifies you: no name, email or device ID. If you decline, we keep only the outcome.

Code, protocol and results: github.com/Sophie-S-Z/push-back
