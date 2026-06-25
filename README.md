# golden-set-eval

A [Claude](https://claude.com/claude-code) skill for building **golden sets** —
curated, ground-truth-verified datasets to test AI systems and prove a change
actually improved things instead of quietly breaking them.

> An AI system doesn't pass or fail like a pure function. It's right *most* of the
> time, and the real question is always comparative: **is this version better than
> the last one?** A golden set is the instrument that makes that question answerable.

## Why this skill exists

Most "how to evaluate LLMs" material is a catalog of metrics (BLEU, ROUGE, F1, …).
This skill is the opposite: it's a **method** focused on the one thing those catalogs
skip — how to avoid a **false green**, where the test passes and the feature still
breaks in the user's hands. Everything here exists to prevent that.

The seven principles at the core:

1. **The harness mirrors the real flow** — not a simplified rewrite. (The #1 source of false greens.)
2. **Verified ground truth, never guessed** — tag the provenance of every label.
3. **Key negatives, not trivial ones** — near-misses that share surface with the target catch leakage.
4. **Separate "bug" from "known limit"** — a weak-signal candidate below the gate is recall debt, not a regression.
5. **Every item has a tier + rationale** — so you know where to look when a number moves.
6. **Cheap-first, under a cost gate** — climb from free retrieval metrics to expensive LLM-judge only as needed.
7. **Fixes are structural, never case-by-case** — a regex to pass the set is overfitting, which is exactly what the set exists to detect.

Plus: error analysis as the step-zero that grounds the whole set in real failures,
how to tell a real improvement from reranker noise, and how to freeze a live
diagnosis into a deterministic CI test.

## What's inside

```
golden-set-eval/
├── SKILL.md                  # the cross-cutting method (read this first)
└── references/
    ├── matching.md           # matching / vector-search / ranking
    ├── rag.md                # RAG / retrieval / semantic search / abstention
    └── llm-judge.md          # LLM-as-judge for subjective output
```

`SKILL.md` holds the method that applies to any AI system. The references are
ready-to-copy, worked examples for the three most common shapes — replicate the
structure, swap in your data.

## Install

**Quickest — one command** (zero dependencies, nothing global installed):

```bash
# user-level (available in every project)
npx github:G59-Toneli/dataset-eval-skill

# project-level (only this repo)
npx github:G59-Toneli/dataset-eval-skill --project

# or a custom skills folder
npx github:G59-Toneli/dataset-eval-skill --dir path/to/skills
```

Then restart Claude Code (or run `/reload-plugins`).

**Manual** — copy the `golden-set-eval/` directory into a skills folder Claude Code reads:

```bash
cp -r golden-set-eval ~/.claude/skills/     # user-level
cp -r golden-set-eval .claude/skills/        # project-level
```

It triggers on requests like *"how do I test this?"*, *"did this actually get
better?"*, *"build me a golden set"*, *"why doesn't the search find X?"*, or
*"evaluate the matching/RAG"* — even when the phrase "golden set" never comes up.

## Credits

Distilled from real production AI-evaluation work, with method cross-checked against
practitioners' writing on LLM evals (error analysis, LLM-as-judge calibration,
RAG metrics). See `SKILL.md` for the full method.

## License

MIT — see [LICENSE](./LICENSE).
