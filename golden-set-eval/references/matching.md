# Golden set — Matching / vector-search / ranking

For systems that take a **query** (a seeker, an intent, a tag) and return a
**ranking of candidates** (people, companies, items), with a pipeline shaped like
*retrieval → rerank → gate → collapse*. Running example below: a professional
network that matches a user's stated need against the people in their graph.

## Shape of the golden set

One file per query-case. It's not a flat list of items — it's a **seeker + the
network/pool of candidates**, each candidate annotated with what's expected of it and
what the real pipeline did with it.

```jsonc
{
  "_meta": {
    "title": "Seeker searches 'Software Developers' (abstention bug)",
    "source": "FAITHFUL flow (real retrieval RPC, max_degree=3, K=4 items/user, + real rerank edge with gate 0.15) against the seeker's REAL graph in PROD, read-only",
    "harness": "scripts/eval/faithful-flow.mjs (live)",
    "root_cause": "domain-gate vocabulary mismatch: the seek domain was the raw category 'tech'; candidate offer items use the taxonomy value 'technology'. allowedDomains={'tech'} never contains 'technology', so the devs (final score 0.15–0.33) fall below CROSS_DOMAIN_MIN 0.35 → all cut → abstention",
    "gate": 0.15,
    "cross_domain_min": 0.35,
    "note_scores": "pipeline_observed.final = the cross-encoder final score from the faithful run; varies ~±0.01 between runs (reranker is non-deterministic)"
  },
  "seeker": {
    "id": "seeker-01", "display_name": "Seeker (CEO)",
    "graph_degree1_count": 27,
    "data_smell": "433 stored 'confirmed need' rows / 322 distinct — heavy per-thread duplication"
  },
  "query": {
    "need_label": "Software Developer",
    "vector_text": "software development",          // what actually goes to retrieval
    "category": "tech",
    "derived_seek_domain_PRODUCTION": "tech",        // what prod sends (buggy)
    "derived_seek_domain_CORRECT": "technology"      // what it should send
  },
  "expected_contract": {
    "with_production_seekDomain_tech": "ABSTENTION (0 pass) — bug reproduced",
    "with_fixed_seekDomain_technology": "7 devs pass; non-devs / cross-domain stay CUT",
    "non_devs_must_never_pass": true,
    "retrieval_parity": "the RPC returns 97 rows / 25 users regardless of the domain string → mapping the domain has ZERO retrieval regression"
  },
  "graph": [
    {
      "id": "dev-01", "display_name": "Candidate A", "title": "Full-Stack Developer",
      "degree": 2, "best_item_domain": "technology",
      "best_item_text": "I build responsive web applications",
      "pipeline_observed": { "cosine": 0.590, "reranker": 0.334, "final": 0.334,
                             "passed_min_score_PROD": false, "outcome_PROD": "DOMAIN-GATE-CUT" },
      "expected": { "should_appear": true, "tier": "strong",
                    "rationale": "genuine full-stack dev, highest score; cut only by the vocab mismatch" }
    },
    {
      "id": "neg-hr-01", "display_name": "Candidate H", "title": "HR Manager",
      "degree": 1, "best_item_domain": "education",
      "best_item_text": "I develop training programs",
      "pipeline_observed": { "cosine": 0.544, "reranker": 0.247, "final": 0.247,
                             "passed_min_score_PROD": false, "outcome_PROD": "DOMAIN-GATE-CUT" },
      "expected": { "should_appear": false, "tier": "cross_domain_leak",
                    "rationale": "KEY NEGATIVE: 'develop training programs' matches 'develop' but it's HR/education, not software. The gate must keep cutting it even after the fix (education ∉ {technology}, score 0.247 < 0.35). Proof that sending the domain is needed for precision." }
    }
    // … every candidate in the pool, positives and negatives
  ]
}
```

## How to curate the candidate pool

The pool must contain all three groups — without all of them, the set has no power:

1. **Strong/medium positives** (`should_appear: true`, tier `strong`/`medium`): the
   ones the system *must* return. Verify they're genuine (read the title + the real
   offer item, not just the name).
2. **Gold negatives** (`should_appear: false`, tier `cross_domain_leak`): the
   near-misses that match the surface but are the wrong category (the HR manager who
   "develops training programs"). These are what prove the domain/precision filter is
   needed. Without them, you "fix" recall and open a leak.
3. **Below-gate-on-merit** (`should_appear: false`, tier `below_gate_weak_signal`):
   genuine candidates whose signal is too weak (generic offer text like *"responsive
   web apps"*) that stay below the gate **even with the fix**. Marking them as
   not-a-bug stops you from lowering the gate and contaminating the result. It's
   recall backlog, not regression.

## Metrics

- **Abstention**: does the case return zero? Is that expected (out-of-network) or a bug?
- **Precision@k / leak**: did any gold negative pass? (must always be 0)
- **Recall of the strong ones**: did all the `strong` items show up?
- **Sensitivity**: do the `borderline` items (just above the gate) flip between runs?
  Note the reranker noise in `_meta` so you don't chase a ghost.

## Faithful harness (Phase 1)

The critical point: **reuse the production server-side**, don't reimplement it.

- Call the **real retrieval RPC** with the same parameters the app uses (creator
  user id, max degree, match limit, K items per user).
- Call the **real rerank edge function** with the same seeds/domains/flags (seed
  expansion, seed domains, gate, cross-domain-min).
- The **seeds and the derived domain** must be computed exactly as production
  computes them — if you map the domain in the harness but prod sends it raw, you
  just fabricated a false green (that was the exact category→domain bug above).
- Access: a service-role key (mirrors the edge function). Read-only whenever
  possible; note that the 100%-faithful flow creates an ephemeral record (it's what
  the app does on every search — non-destructive, but it writes).

Run A/B variants to isolate the cause (e.g. raw vs mapped domain × raw vs enriched
seed) — that's how you separate the root cause from competing hypotheses and refute
the false ones.

## Phase 2 (frozen / CI)

1. **Pure unit** of the fixed logic: `categoryToDomain('tech') === 'technology'`, and
   "the domain sent ∈ the taxonomy, never the raw category".
2. **Frozen replay**: freeze the ~N observed RPC rows + the reranker scores into a
   fixture; assert that `seekDomains=['tech'] → 0 pass` and `mapped → 7 devs + gold
   negative stays cut`. Mock the boundary (DB client / `fetch`).
3. **Gated live guard** (optional, outside CI): re-runs the real flow behind a flag
   to catch network drift.
