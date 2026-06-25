---
name: golden-set-eval
description: >-
  How to build a golden set (a curated, ground-truth-verified dataset) to test
  AI systems — matching/vector-search, RAG/retrieval, classifiers, extraction,
  LLM-as-judge. Use whenever you need to prove an AI change improved things (and
  didn't regress), diagnose why an AI result is wrong (zero results, hallucination,
  wrong abstention, bad ranking), build an evaluation harness, measure
  recall/precision/abstention, or stand up a deterministic AI test for CI.
  Triggers on requests like "how do I test this?", "did this actually get
  better?", "build me a golden set", "why doesn't the search find X?", "evaluate
  the matching/RAG/retrieval", even when the person never says "golden set".
---

# Golden set for testing AI

## Principle Zero

An AI system doesn't pass or fail like a pure function. It's right **most** of the
time, and the real question is always comparative: *is this version better than the
last one?* A golden set is the instrument that makes that question answerable — a
**curated** set of inputs with the **verified expected output**, which you run the
system against before and after every change.

A golden set's entire value is its **fidelity**. A golden set that doesn't reflect
the real production flow, or whose ground truth was guessed instead of verified,
gives you a **false green**: the test passes and the feature breaks in the user's
hands. Almost everything in this guide exists to prevent that false green.

## The cycle

```
0. Error analysis             → read real traces; let the FAILURES define what to measure
1. Map the REAL production flow→ what goes in, what comes out, what it passes through
2. Verify the ground truth    → observe the real output; don't guess
3. Curate the items (+/−)     → include the key negatives, not the trivial ones
4. Write a FAITHFUL harness   → mirror production; reuse the real code
5. Run → measure → diagnose   → bug? or a known limit of the system?
6. Freeze for CI              → frozen fixture, no network/clock/order dependence
```

Steps 0–5 are **Phase 1 (live / diagnosis)**: runs against real data, used to
understand the system and curate the set. Step 6 is **Phase 2 (frozen / CI)**: it
freezes what you learned into a fast, deterministic test that guards against
regression forever. Don't skip Phase 1 — it's where you discover that what you
*thought* was the ground truth was actually wrong.

## Step zero: error analysis (where the items come from)

Before inventing any evaluation criteria, **look at the data**. The #1 (and most
expensive) mistake teams make is designing elaborate metrics without ever reading
the system's real output — you end up measuring what's easy to measure, not what's
actually breaking.

The method (open → axial coding, borrowed from qualitative research):

1. **Gather real traces** — production inputs + outputs. Aim for **100+** to start.
2. **Open coding** — read trace by trace and write free-text notes on what went
   wrong. Note only the **first upstream error** in each trace: chained systems
   cascade, and fixing the upstream cause usually kills the downstream errors.
3. **Axial coding** — group the notes into **5–10 distinct failure modes** (an LLM
   helps cluster; refine by hand). Count the **frequency** of each.
4. **Stop at saturation** — when ~20 traces in a row reveal no new failure mode,
   you've covered the failure space. You don't need to read all ten thousand.
5. **Prioritize by frequency** — the most frequent modes define what the golden set
   must cover and which key negatives matter. A human (ideally **one** domain
   expert, to keep the judgment consistent) makes the call.

This is where the items, the tiers, and the gold-standard negatives come from —
grounded in data instead of guesswork. Repeat this step periodically: new failure
modes appear as the system and its usage change.

## Pick the variant

The skeleton is the same, but the item shape and the metrics change per system
type. Read the reference that matches your case **before** building the set:

| Your system… | Read |
|---|---|
| Matching, recommendation, vector-search, ranking people/items, "find who fits X" | `references/matching.md` |
| RAG, semantic search, question→document/passage, knowledge-base chatbot, abstention | `references/rag.md` |
| Evaluating **subjective** output via LLM-as-judge (quality, tone, "did it answer well?") | `references/llm-judge.md` |
| Classifier, extraction, other | use the cross-cutting method below + the closest item skeleton |

The references are real, ready-to-copy examples — not empty skeletons. Replicate the
structure, swap the data.

## The principles that prevent false greens

These hold for **every** variant. They are the heart of the skill.

### 1. The harness mirrors the real flow — not a simplified version

The most expensive trap. It's tempting to rewrite a "clean" version of the pipeline
in the harness (easier to test). Then the harness computes one thing and production
computes another: the test goes green and the bug stays alive.

> **Real case:** a calibration harness for a domain gate applied a category→domain
> mapping that **production did not apply**. The test passed; the real search
> abstained (zero results). The harness didn't mirror production's real domain
> computation. Months of false green.

Reuse the production code wherever you can: call the same RPC, the same edge
function, the same helper. If you must replicate logic, replicate it **verifiably**
and state explicitly what was replicated and why. If your flow has several steps
(e.g. first turn + structured context answers + strategy + second turn), the harness
reproduces **all** of them — not a simplified conversation.

### 2. Verified ground truth, never guessed

Each item carries the expected output **and where it came from**. Tag the
provenance: `transcript-verified` (I read the real content), `probe-observed` (I ran
a read-only probe against prod and saw it), `title-inferred` (deduced from a title —
weaker), `generated` (an LLM produced it, **not yet curated**). Guessing the ground
truth contaminates every metric that comes after it.

Schema is ground truth too: **consult the real schema** (tables, columns, types)
before writing queries. Don't trust memory or "obvious" names — they change and give
you silent errors.

### 3. Key negatives, not trivial ones

A golden set with only positives measures recall but never catches leakage (false
positives). And obvious negatives (a lawyer when you search for developers) test
nothing — any system gets those right. The signal comes from **near-misses**: items
that share vocabulary/surface with the target but are the wrong category.

> **Real case:** searching for *software developers*, the HR manager whose profile
> said *"I develop training programs"* is the gold negative — it matches the token
> "develop" but it's HR, not software. If she leaks into the results, the filter is
> too loose. That negative proves the domain filter is **necessary**.

### 4. Separate "bug" from "known limit of the system"

Not every item that fails to show up is a regression. A genuine candidate whose
signal is simply too weak (generic offer text, poor embedding) falls below the gate
**on merit**, not because of a bug. Mark it `should_appear: false` with an honest
tier (e.g. `below_gate_weak_signal`) and a `rationale`. This stops you from
"fixing" the gate and opening a leak — and makes explicit what's recall debt (future
improvement) vs what's contract (must not break).

### 5. Every item has a tier + rationale

`expected: yes/no` isn't enough. Record **how** expected and **why**: `strong` (must
show up), `medium`, `borderline` (just above the threshold, sensitive to noise),
`cross_domain_leak` (gold negative), `below_gate_weak_signal` (not a bug). The tier
tells you where to look when a number moves: a `borderline` that vanished may be
reranker noise; a `strong` that vanished is a fire.

### 6. Cheap-first, under a cost gate

Climb the ladder from cheapest to most expensive and stop as soon as you have signal:
1. **Retrieval / similarity** — nearly free (embeddings only). Measures recall@k, MRR.
2. **Real pipeline / abstention** — calls the real edge function, **costs** money and
   sometimes **writes to prod** (an ephemeral record). Run under a budget and clean
   up what you created.
3. **Generation / LLM-as-judge** — the most expensive. Faithfulness (is the answer
   grounded in the context?), citation, quality. When the output is subjective and
   you'll use an LLM to judge it, read `references/llm-judge.md` — **the judge is an
   AI system and also needs a golden set** (validate it against a human), otherwise
   it becomes one more source of false green.

Most bugs surface at rung 1. Don't spend rung 3 before exhausting rung 1.

**How many items?** You don't need thousands. Practical references: **100+** traces
for error analysis (until saturation); **50–100** hand-labeled examples to calibrate
an LLM judge; a handful of well-chosen contract cases (with the gold negatives)
already guards against the regressions that matter. Diversity (covering the real
failure modes) beats volume.

### 7. Fixes are semantic/structural, never case-by-case

When the golden set reveals a bug, the fix must generalize. It's **forbidden** to
patch it with a phrasing regex or a keyword list to "cover the set's cases" — user
input is infinite; that becomes whack-a-mole and gives a false sense of repair. The
root cause is almost always structural (a misaligned vocabulary, a classification by
evidence) — fix it there. If you catch yourself writing a list of strings to pass
the test, **stop**: you're overfitting the golden set, which is exactly what it
exists to detect.

## Anatomy of an item (cross-cutting)

Every item, in any variant, tends to have:

```jsonc
{
  "id": "stable and readable",          // survives reordering
  "input": { /* the real input */ },     // question, seeker, text to classify…
  "expected": {
    "should_appear": true,               // or the label/doc/class expected
    "tier": "strong",                    // strong|medium|borderline|leak|below_gate…
    "rationale": "why this is the expected outcome"
  },
  "ground_truth_source": "probe-observed", // provenance (principle 2)
  "pipeline_observed": { /* real scores from the diagnosis run, w/ a noise note */ }
}
```

Plus a `_meta` block at the top of the file: title, date, a **description of the real
flow the set mirrors**, root cause (if diagnosed), and the relevant thresholds
(gate, cross-domain-min) — so whoever reads it later understands the contract without
archaeology.

## Small deltas: real improvement or noise?

A golden set is comparative, so you'll constantly ask "did this change help?" When
the delta is large and categorical (0 → 7 results, an abstention that's now gone),
trust your eyes. But many AI components are **non-deterministic** — rerankers, LLM
judges, anything with temperature > 0 or a stochastic backend — so a small metric
move (recall 75% → 78%) can be pure noise.

Two cheap habits keep you honest:
- **Run each case N times** (3–5) and look at the spread, not a single number. Record
  the observed noise band in `_meta` (e.g. "reranker final varies ±0.01") so
  future-you doesn't chase a ghost.
- **For aggregate metrics, check significance before claiming a win.** A paired test
  (paired t-test, or a bootstrap over the per-item scores) tells you whether the
  difference is likely real; an effect size (e.g. Cohen's d) tells you whether it's
  big enough to care. A one-point move on 20 high-variance items is not a result.

Rule of thumb: the smaller the delta and the noisier the component, the more you need
repetition + a significance check before you ship "it improved".

## Phase 2: freezing for CI

A good CI test is deterministic: no real clock, no network, no order dependence. So
after the live diagnosis, **freeze**: save the observed rows from the data source +
the scores into a fixture, and write two kinds of test:
- **pure unit** of the logic you fixed (e.g. `categoryToDomain('tech') ===
  'technology'`) — fast, no boundary.
- **frozen replay** of the gate/ranking over the fixture (e.g. raw domain → 0 pass
  vs mapped domain → N pass + the gold negative stays cut).

Optional: a **gated live guard** (runs only behind a flag, outside CI) that re-runs
the real flow periodically to catch *drift* — prod data changes, the fixture doesn't.
Mock the boundary (DB client / `fetch`) in CI tests.

## Privacy: sanitize before you version or share

Golden sets built from production data often carry **PII** (real names, user IDs) and
internal architecture details. Before committing one to a repo — and especially
before publishing — pseudonymize: replace real names/IDs with stable handles
(`seeker-01`, `dev-03`) and keep any mapping out of version control. The set stays
just as useful for testing; you just don't leak data.

## Checklist before calling it "tested"

- [ ] Does the harness call the **real production code** (or replicate it verifiably and documented)?
- [ ] Was each item's ground truth **observed**, with provenance tagged?
- [ ] Are there **key negatives** (near-misses), not just trivial ones?
- [ ] Does each item have a **tier + rationale**, and are the non-bugs marked as such?
- [ ] Does `_meta` describe the mirrored flow and the thresholds?
- [ ] If you made a fix, is it **structural** (not a regex/list to pass the set)?
- [ ] Is there a frozen fixture + deterministic CI test (Phase 2)?
- [ ] Is the set **free of PII** before it gets committed/shared?
