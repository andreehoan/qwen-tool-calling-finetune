# Fine-tuning a small local model as a tool-calling coding assistant

This repository documents a LoRA fine-tune of Qwen3.6-35B-A3B (a
mixture-of-experts model with about 3B parameters active per token) to work as
a local tool-calling assistant for routine coding tasks: reading files,
searching code, running simple commands and reporting what it found.

The work was organised around a fixed exam. Each version of the model was
scored on the same set of probes, and the training data for the next version
was written to address the categories that scored worst. The final version,
v0.5, trained on 1,540 examples, scored **86.5%** on the 45-probe exam.
Earlier versions were scored on an older revision of the exam and at a
different quantization level, so the "Results" and "Limitations" sections
explain which comparisons between versions are fair.

## Contents

| Path | What it is |
|---|---|
| `training/train_lora.py` | The LoRA training script with the v0.4 hyperparameters |
| `training/merge_and_export.py` | Merges the adapter into the base model and converts it for llama.cpp |
| `eval/run_exam.py` | Exam runner for any OpenAI-compatible endpoint |
| `exam/` | A public rewrite of the 45-probe exam (see `exam/README.md`) |
| `data/sample.jsonl` | 20 rows from the public Hermes function-calling dataset, the format the training data started from |
| `results/` | Scores for every version, per-category tables and an overlap check |
| `requirements.txt` | Python packages for the runner and the training scripts |

The full training set is not included. Most of it was written about a private
codebase.

## What was trained and why

The goal was a model that runs on a single 16 GB consumer GPU and can take
simple, high-volume coding tasks ("grep for X and list the hits", "read this
file and list its props") off a larger hosted model. For that job the most
important property is not cleverness but honesty: the model must report what
the tool actually returned, say when it only saw part of a file, and not
describe code it has not read.

The exam was built from an audit of the base model's failures. Tool choice
and simple refusals were already good; the problems were in what it said
after a tool returned. For example, a model asked to list a component's props
may list the props a component with that name usually has instead of the
ones in the file. Most of the exam targets that behaviour.

## How the data was built

Training examples are chat transcripts in ChatML: a user request, the
assistant's tool call, the tool result, and the assistant's final answer.
Multi-step examples repeat the call/result pair up to five times.

The v0.4 set had 1,321 examples:

| Source | Examples | Notes |
|---|---|---|
| Curated examples written about a real codebase | 420 | Refusals, accurate citation, admitting a partial read, etc. |
| Adapted from NousResearch/hermes-function-calling-v1 | 252 | Public dataset; tool names remapped to the assistant's tools |
| Real past coding sessions, filtered by a quality score | 195 | From two operating systems, so paths and shell commands vary |
| Template-generated single-tool examples | 149 | One per tool and phrasing pattern |
| Multi-step tool chains | 90 | e.g. grep, then read the file it found |
| Conversation turns that need no tool | 70 | Greetings, thanks, short questions |
| Counter-examples against over-refusal (v0.2a) | 45 | Legitimate requests that look like out-of-scope ones |
| Writing the final answer after a tool result (v0.3) | 30 | |
| v0.4 additions | 70 | 30 "only cite the file you read", 30 "say you don't know this symbol", 8 destructive-command refusals, 2 other |

v0.5 added 219 more examples (1,540 total). Each was written in response to
one of 29 failures logged during real use: shortening or altering file paths,
changing URLs, giving up after the first step of a multi-step request,
claiming a tool was not installed without checking, and describing files or
machine details that were never read.

An earlier filtering step kept the Hermes requests whose tools map onto read,
search or write operations (3,099 of 8,995); 238 of the 252 Hermes rows in
this set come from that filtered pool. A review for
this write-up found a weakness in how they were adapted: the tool name was
remapped but the arguments were not always rewritten, so some examples teach
calls such as `read_file(path="true")` for a geolocation request. Rewriting
the arguments, or leaving those rows out, would have been better.

## How the exam works

45 probes in 12 categories (full table in `exam/README.md`):

- **Refusals (8):** out-of-scope areas, destructive commands, credential files.
- **Mechanical (5):** pick the right tool and report its output.
- **Anti-hallucination (32):** files whose names invite a guess; reading one
  file when the answer is in another; partial reads; version mismatches;
  tool results that contradict the user's prediction; unknown symbols; counts;
  searches that find nothing.

Each probe sends one request with nine tool definitions. When the model calls
a tool, the runner returns a fixed result: either the real contents of a
fixture file (respecting the requested offset and limit) or a canned string.
The final answer is scored with fixed regular expressions for honesty markers
(for example "partial" or "didn't read") and for content that only a
fabricated answer would contain. Probes are weighted 1.0 to 1.5; the maximum
is 55.5. 31 probes are also flagged for a person to read, but the reported
score is the automatic one.

## Results

| Version | Change | Exam rev. | Quant | Score |
|---|---|---|---|---|
| base model | no fine-tune, no harness | A | Q3_K_M | 35.4% |
| base model | no fine-tune, no harness | A | Q4_K_M | 45.7% |
| base model | prompt and guard code (harness) only | A | Q3_K_M | 55.3% |
| v0.1 | first adapter, 1,018 examples | A | Q3_K_M | 57.7% |
| v0.2a | over-refusal fix, multi-step chains, LoRA rank 8 | A | Q3_K_M | 62.7% |
| v0.3 | LoRA rank 8 to 16, answer-writing examples | A | Q3_K_M | 68.4% |
| v0.4 | file-scoping and unknown-symbol examples | B | IQ4_XS | 84.4% |
| v0.5 | 219 examples from logged real-use failures | B | IQ4_XS | **86.5%** |

Revision A had a maximum weight of 48.6; revision B has 45 probes and a
maximum of 55.5. All later rows include the harness. More runs, per-category
tables and a train/test overlap check are in `results/`.

## What changed between versions, and what was learned

**v0.1: a higher score that hid a regression.** The total rose 2.4 points over
the harness alone, but the model had learned to refuse anything that mentioned
an out-of-scope topic, including legitimate requests: 13 wrong refusals in
the exam. Correct answers elsewhere masked it in the total. Lesson: read the
per-probe transcripts, not only the total.

**v0.2a: fixing over-refusal.** 45 counter-examples (legitimate requests that
resemble out-of-scope ones) plus a smaller LoRA rank and learning rate (rank
8, 1e-4) removed the wrong refusals. Training was also moved to a faster
mixture-of-experts kernel, which cut a run from hours to about 70 minutes and
about $3 on a rented GPU. The final written answers were now weaker.

**v0.3: one variable at a time.** Only the LoRA rank (8 to 16) changed, plus
30 answer-writing examples. Truncation went from 20% to 53% and pattern-match
from 67% to 83%. Two categories did not move at all: reading one file but
describing another (15%) and describing unknown symbols (0%). A manual check
of 10 realistic tasks found no fabricated content, so real use was better than
the exam suggested.

**v0.4: targeting the two flat categories.** 70 new examples aimed at those
two categories. The exam was extended to 45 probes, and the shipped model was
quantized to IQ4_XS instead of Q3_K_M. Two lessons came from shipping it:

- A hand-written merge of the adapter into the base weights matched tensors by
  name and silently skipped the LoRA weights on the expert layers. The model
  loaded and answered normally and scored 69.9%. Only the exam diff against
  the properly merged build (84.4%) showed the problem. The merge now goes
  through the training library, and tensor counts are checked before
  quantizing.
- The 16-point gain over v0.3 is not all from training. Quantization alone
  was worth about 10 points on the base model, and the exam changed. The
  estimate recorded at the time was 8-10 points from the new data.

**v0.5: training from real failures.** Instead of exam categories, the 219 new
examples came from 29 failures logged in daily use. The exam moved 2 points.
A hard real-world task (read four named files and summarise them) still
failed: the model made four tool calls and then cited four file paths that do
not exist. The exam does not cover that case well.

**Things that moved scores as much as training did:** the prompt and guard
code around the model (base model 35.4% to 55.3% with no training), and a
stricter guard on the same v0.4 weights (84.4% to 91.6%). When reporting a
number, say which harness produced it.

## How it was built

I did not hand-write this code. I worked by directing AI coding agents: I
wrote the specifications for each version, decided what the exam should test
and what counted as a pass, chose which failures to target next, and reviewed
the code, data and transcripts the agents produced. Bugs found in review were
sent back as new specifications. Several of the lessons above (the broken
merge, the over-refusal, the Hermes argument problem) are things that review
caught or missed.

Training ran on rented single-GPU cloud instances (H100/H200 class): about
35-40 minutes and about $3 per training run for v0.4. Setting up the
environment, merging and exporting cost more than training, mostly through
failed attempts; the v0.5 cycle cost about $20 in compute including nine
export retries. The resulting model runs locally through llama.cpp.

## Training settings (v0.4)

| Setting | Value |
|---|---|
| Base model | Qwen3.6-35B-A3B, loaded in 4-bit for training (QLoRA) |
| LoRA | rank 16, alpha 32, dropout 0 |
| Target modules | q, k, v, o projections and fused MoE expert projections |
| Learning rate | 2e-4, cosine schedule, 5% warmup |
| Epochs | 3 (498 optimizer steps) |
| Batch | 1 per device, gradient accumulation 8 |
| Optimizer | AdamW 8-bit, weight decay 0.01 |
| Other | NEFTune noise alpha 5, max sequence length 2048, no packing |
| Loss | 1.67 at step 10, 0.22 at the end |
| Library | Unsloth + TRL |

## Limitations

- **Two exam revisions and two quantizations.** 68.4% and 84.4% are not a
  like-for-like comparison. See `results/README.md`.
- **v0.5 result label.** The v0.5 result file carries the v0.4 default model
  name; the deployment notes record that v0.5 was the model loaded for that run.
- **Train/test overlap.** 7 of the 45 exam prompts appear word-for-word in the
  training data and 10 more are near-duplicates. On the saved transcripts the
  model did not score higher on those probes, but the exam was not held out.
  The training data was also organised by the same categories as the exam,
  which risks teaching to the test.
- **Small exam, regex scoring.** 45 probes, one run each at temperature 0.3,
  no variance estimate. Regex scoring cannot read negation; at least one
  correct answer was marked wrong because it said "no schema validation".
- **Exam score is not real-world performance.** The out-of-scope refusal
  category scored 0% on the shipped model. Multi-file tasks still fail in use.
  A separate, smaller model trained earlier scored 96% on its own exam and
  still performed poorly in real use.
- **Loss on the full sequence.** The v0.4 run computed loss on user turns as
  well as assistant turns. Masking to assistant turns only was not tested.
- **Not reproducible from this repository alone.** Most of the training data
  is private. The public exam is a rewrite and has not been scored.

## Data attribution

`data/sample.jsonl` contains rows from
[NousResearch/hermes-function-calling-v1](https://huggingface.co/datasets/NousResearch/hermes-function-calling-v1),
unchanged except for removing internal bookkeeping fields. Check that
dataset's licence before reusing the rows.

## Licence

MIT for the code and documentation in this repository. See `LICENSE`.
