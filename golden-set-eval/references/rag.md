# Golden set — RAG / retrieval / semantic search

For systems that take a **question** and must find the right **document/passage** in
a knowledge base (and, in the end, generate an answer *grounded* in it or **abstain**
if there's no basis). Running example below: a knowledge-base assistant doing RAG
over video-lecture transcripts.

## Shape of the golden set

A list of question→expected-target items. Include **positives** (the question has an
answer in the base) and **negatives** (out-of-domain → must abstain).

```jsonc
{
  "knowledge_base": "lecture-transcripts-kb",
  "note": "transcript-grounded; the 'paraphrased' variant tests semantic retrieval. CURATE before promoting to official.",
  "items": [
    {
      "id": "kb-lesson17-d",
      "question": "How do I adjust the dynamic range on the scan?",
      "variant": "direct",                       // uses the passage's vocabulary
      "type": "positive",
      "expected_doc_id": "…",
      "expected_start_seconds": 412,             // fine-grained ground truth (timestamp)
      "ground_truth": "transcript-verified"      // I read the real chunk
    },
    {
      "id": "kb-lesson17-p",
      "question": "Can I control the image contrast depending on the region?",
      "variant": "paraphrased",                  // SAME intent, WITHOUT the exact words
      "type": "positive",
      "expected_doc_id": "…",
      "ground_truth": "transcript-verified"
    },
    {
      "id": "neg-scheduling",
      "question": "How do I book an appointment?",
      "type": "negative",
      "expected": "ABSTAIN (0 chunks about scheduling in the base)"
    }
  ]
}
```

## Curation

- **Verified positives**: prefer `transcript-verified` (you read the chunk that
  answers) over `title-inferred` (deduced from a title — weaker). When feasible,
  anchor on the **timestamp/offset** of the passage — that tests fine-grained
  retrieval, not just "found the right document".
- **Paraphrased variant**: for each direct question (which uses the passage's words),
  write a version with the **same intent but without the exact vocabulary**. The
  direct one tests lexical match; the paraphrased one tests real **semantic**
  retrieval. A set with only direct questions overstates recall.
- **Out-of-domain negatives**: plausible questions whose topic **doesn't exist** in
  the base → the system must abstain. These catch hallucination.
- **Generate then curate**: you can generate candidates by sampling substantial
  chunks and asking an LLM for a factual question answerable by *that* chunk + a
  paraphrase. Mark them `generated` and **curate before officializing** — LLMs
  produce generic/rhetorical questions that pollute the metric.

## Metrics (per rung)

**Rung 1 — retrieval, ~free (embeddings only):**
- **recall@k** (k=1,3,5): is the expected doc/chunk in the top-k? Measure at the
  **document** level and the **chunk** level separately — picking the right document
  is usually easy; finding the right passage inside it is the hard part.
- **MRR**: average position of the hit.
- **timestamp-hit**: does the retrieved chunk cover the expected offset?
- **negative separation**: does the similarity of negatives drop below that of
  positives? (Frequent spoiler: **no** — see the trap below.)

**Rung 2 — abstention/grounding, costs money + writes to prod (gated):**
- calls the **real edge function**, measures whether it abstains on negatives and
  answers on positives.
- run under a budget, **clean up** the conversations it creates.
- **context recall / context precision** (Ragas vocabulary): *recall* = was the right
  passage among those retrieved? *precision* = how much of what was retrieved was
  relevant? High recall + low precision = retrieving too much (tune top_k); low
  recall = missing evidence (raise top_k, hybrid search, query expansion).

**Rung 3 — generation, LLM-as-judge (most expensive):**
- **faithfulness**: is the answer grounded in the retrieved context? The robust way
  to measure it is to **decompose the answer into atomic claims and verify each one**
  against the passage — it catches hallucinations that a "looks right" pass lets
  through. Plus citation correctness.
- **faithfulness + context recall are the highest-signal metrics** — they catch the
  two most common failures (hallucination and incomplete retrieval). If you gate CI
  on anything from generation, gate on these.
- ⚠️ **Don't collapse everything into a single "score"** (the average hides signal:
  great faithfulness masks terrible recall). Report per-metric.
- ⚠️ **Don't trust magic targets** (faithfulness 0.75, recall 0.8 that float around
  online) — they're generic. Set the baseline with **your** data and gate against
  regression from it.
- This judgment uses an LLM-as-judge → apply the discipline in `llm-judge.md`
  (binary, validate against a human), otherwise the generation metric becomes a false
  green.

## Trap: abstention ≠ similarity

The decision to abstain is almost never separable by embedding similarity alone.

> **Real case:** the negative *"how do I book an appointment?"* scored chunk
> similarity **0.610** — *above* real positives (mean 0.583). Topical overlap
> (appointment/patient) fools the cosine. Result: the edge function **hallucinated** a
> scheduling answer. And at the same time it abstained on valid short questions that
> contained a distinctive term (false abstention 16.7%).

Lesson: **don't try to fix abstention by tweaking the similarity threshold** — it's
proven not to separate (the topical OOD outscores the valid positive). You need a
**better signal** (grounding on a distinctive term, verifying the concept is present
in the chunk), not a higher threshold. This is the "structural fix, not case-by-case"
principle applied to RAG. And it's the kind of bug that **only rung 2 (real edge)
reveals** — rung 1 alone can't see it, because the similarity lies.

## Faithful harness

- **Mirror the pipeline in phases** like production (e.g. Phase A: document-level
  match → Phase B: chunk-level match within the selected documents).
- Use the **same embedding model and the same dimension as ingestion** (e.g.
  `text-embedding-3-small`, dim 1536) — a different embedding from the one indexed
  invalidates the whole comparison.
- Access: retrieval RPCs often grant `EXECUTE` only to `service_role`/`authenticated`
  — use a service-role key (mirrors the edge function).

## Phase 2 (frozen / CI)

- Freeze a set of questions + the expected doc_ids/scores into a fixture and test
  deterministic recall@k with mocked or pre-computed embeddings.
- Run the set **before/after** any change to retrieval and compare — tools like
  experiment trackers help you version the runs and see the delta.
