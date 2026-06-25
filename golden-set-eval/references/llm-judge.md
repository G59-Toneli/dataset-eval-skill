# Golden set — LLM-as-judge (subjective output)

When what you're evaluating has no single code-verifiable answer (tone, quality of a
response, "did it answer the question well?", "should it have escalated to a human?"),
the evaluator is usually **another LLM judging the output**. The thing almost
everyone gets wrong:

> **The judge is an AI system — so it also needs a golden set.** An unvalidated judge
> is just one more AI giving opinions; it can be systematically wrong and hand you a
> pretty, false number. You validate the judge the same way you validate the system:
> against human ground truth.

## Rule 1: binary pass/fail, never a 1–5 scale

A Likert scale (1 to 5) looks informative but it's a trap: nobody can articulate "what
makes this a 3 and not a 4?", so the labels become noise and the metric isn't
actionable. Force **PASS / FAIL**. Binary forces the team to define what *actually*
matters — and the result is direct: it's either acceptable or it isn't. If a case
needs two dimensions (e.g. "grounded?" and "right tone?"), make **two binary
judgments**, not a 1–5 rating.

## Rule 2: validate the judge against ONE human (TPR/TNR, not "agreement")

1. **Pick one domain expert** — a person whose judgment defines what's acceptable.
   One judge = consistency.
2. **Build a diverse set** — covering features, scenarios, personas, and especially
   the failure modes your error analysis surfaced.
3. **The human labels with a critique** (see Rule 3): PASS/FAIL **+ written
   reasoning**, on ~50–100 examples.
4. **Measure agreement with TPR and TNR separately** — do *not* use raw "% correct":
   with imbalanced classes (e.g. 90% of cases pass), a judge that always says PASS
   scores 90% "agreement" and is useless. What matters: of the ones the human failed,
   how many did the judge catch (recall/TNR on the FAILs)? Of the ones the judge
   passed, how many would the human also pass (precision)?
5. **Iterate the judge prompt** on the disagreements until it converges. Reaching >90%
   agreement in a handful of iterations is realistic.
6. **Measure on data the judge didn't see** during calibration — otherwise you're
   measuring memorization.

Without this step, the judge's number is worth no more than a guess. *With* it, you've
earned a cheap, scalable evaluator that you *know* mirrors the right human.

## Rule 3: critique-then-label

When labeling, the human writes a **detailed critique** alongside the PASS/FAIL —
detailed enough that a new employee could understand the reasoning. Two payoffs:
- The act of writing the critique **surfaces tacit criteria** nobody had verbalized
  (which then become part of the evaluation spec).
- The critiques become **few-shot examples** in the judge prompt — that's what raises
  agreement the most.

## Rule 4: know and mitigate the judge's biases

LLM judges have systematic biases. The ones that bite hardest:

- **Position** — in pairwise comparison (A vs B), the judge tends to favor the first
  (or last) response regardless of merit. **Mitigation:** evaluate **both orders**
  (A,B and B,A) and only count a win if it wins in both (or average the scores). Fixed
  order = silent skew, fatal in A/B.
- **Verbosity** — longer answers get better scores even without merit. Harder to
  mitigate (it's in the model, not just the prompt); ask the judge to evaluate
  *correctness*, not apparent completeness, and be suspicious if the winner is always
  the longest.
- **Self-preference / family** — the judge tends to reward outputs from its **own
  model/family**. If you can choose, use a judge from a different family than the
  system being evaluated.

## Pointwise vs pairwise

- **Pointwise** (judge one output at a time: pass/fail) — the default; fits CI and
  Rule 1.
- **Pairwise** (is A better than B?) — useful to compare two versions/prompts; extra
  care with **position** bias (always permute).

## Phase 2 (frozen / CI)

- The **calibrated, versioned** judge (prompt + few-shots) becomes part of the
  harness. Version the judge prompt alongside the code — if the judge changed,
  re-validate against the human before trusting it.
- Keep a **fixed regression set** with the human labels frozen: on every change to the
  system *or the judge*, run it and compare TPR/TNR against the baseline.
- Since the judge is an LLM (it costs money and has variance), run it over a curated
  subset in CI; the full set runs under a cost gate, off the critical path.
