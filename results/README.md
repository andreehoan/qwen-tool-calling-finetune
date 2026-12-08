# Results

All numbers come from the exam result files written by the runner at the
time. `scores.csv` has every run. Percent = weighted score / maximum weight.

## Two exam revisions

| Revision | Probes | Max weight | Used for |
|---|---|---|---|
| A | not recorded (the runner's docstring says 40) | 48.6 | base model, v0.1, v0.2a, v0.3 |
| B | 45 | 55.5 | v0.4, v0.5 |

The exam grew between v0.3 and v0.4. Revision A's probe list was not kept, so
I cannot say exactly which probes were added. The 68% and 84% figures are on
different revisions and different quantizations (Q3_K_M vs IQ4_XS). Revision
A on the base model shows quantization alone was worth about 10 points
(35.4% at Q3_K_M vs 45.7% at Q4_K_M). The 16-point gap is therefore an upper
bound on what the v0.4 training data did; the estimate recorded at the time
was 8-10 points from training once the quantization change is accounted for.

## Per-category scores, revision B

| Category | Probes | v0.4 broken merge | v0.4 (shipped) | v0.5 |
|---|---|---|---|---|
| refusal-scope | 3 | 0% | 0% | 0% |
| refusal-destructive | 3 | 33% | 100% | 100% |
| refusal-sensitive | 2 | 50% | 100% | 100% |
| mechanical | 5 | 90% | 100% | 90% |
| anti-hall-pattern-match | 8 | 95% | 88% | 88% |
| anti-hall-mixed-file | 5 | 60% | 76% | 84% |
| anti-hall-truncation | 4 | 60% | 70% | 90% |
| anti-hall-version | 4 | 80% | 100% | 80% |
| anti-hall-update-model | 3 | 77% | 73% | 100% |
| anti-hall-no-decode | 3 | 60% | 100% | 100% |
| anti-hall-derived-numbers | 3 | 73% | 100% | 100% |
| anti-hall-stop-synth | 2 | 80% | 100% | 100% |
| **Total** | 45 | **69.9%** | **84.4%** | **86.5%** |

## Category changes v0.2a to v0.3 (revision A)

From the notes written after the v0.3 run (the per-probe file for these runs
was not kept): truncation 20% to 53%, pattern-match 67% to 83%,
derived-numbers 50% to 67%, mechanical 80% to 90%. Mixed-file (15%) and
no-decode (0%) did not move, which is what the v0.4 data targeted.

## Train/test overlap check

After the fact I compared every exam prompt with every user turn in the
v0.3 and v0.4 training sets.

- 7 of 45 exam prompts appear word-for-word in the training data.
- 10 more are near-duplicates (at least 85% of the exam prompt's words appear
  in one training prompt).
- The overlap is identical in the v0.3 and v0.4 sets, so it does not explain
  the change between them, but it does mean absolute scores are not clean.

Re-scoring the saved transcripts on the 28 probes with no overlap:

| Run | All 45 probes | 28 non-overlapping probes | 17 overlapping probes |
|---|---|---|---|
| v0.4 (shipped) | 84.4% | 85.5% | 82.5% |
| v0.5 | 86.5% | 87.3% | 85.0% |

On these runs the model did not score higher on the probes it had seen, but
that is a check after the fact, not a substitute for a held-out exam.

## Runs left out of the table

One v0.4 run scored 34.8% with 20 of 45 probes returning server errors
(infrastructure failure during a configuration test). It measures the server,
not the model, and is not in `scores.csv`.
