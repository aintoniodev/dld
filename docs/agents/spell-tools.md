# Spell tools

Four CLIs the `op-spells` skill uses while it writes a Spell. They read `content/` and, for all but `concentration`, the committed `content/embeddings.json`. They fail with a clear message if the embeddings are stale (`pnpm embed` fixes it). All print JSON to stdout; the math lives in `src/content/spell-tools.ts`.

Workflow: **blind draft, then neighbors and vague (both), then revise, then rank.**

1. **Blind draft.** Write the candidate Terms from your own knowledge first, as `{name, definition}`, without looking at the dictionary, so the dictionary does not anchor the draft.
2. **`pnpm neighbors --query-file draft.json [--k 8]`.** For each drafted Term, the nearest dictionary Terms by cosine. `n` is how many Spells cast that Term (`terms` only; `alsoConsidered` does not count) and `N` is the number of Spells. A close neighbour means the Term may already exist; reuse it (by `slug`) instead of adding a near-duplicate.
3. **`pnpm vague --query-file vague.json [--k 8]`.** Run it once the blind draft is closed, alongside `pnpm neighbors`. The file is `["phrase", ...]`: the user's vague words, verbatim, in whatever language they used. It finds the Terms whose `replaces` (en and es) or whose Spells' `vague` phrases match, two ways: **lexical** (case, accents and punctuation ignored, plural and gender folded so "cruda" matches "crudo"; copulas like "se ve" or "looks" ignored; 1.0 for the same phrase, 0.8 when one contains the other, otherwise the Jaccard overlap of their content words, dropped below 0.25 so one stray shared word is not a match) and **vector** (cosine between the query and each stored phrase, embedded alone with the multilingual `Xenova/paraphrase-multilingual-MiniLM-L12-v2`). Each ranking keeps a Term's best phrase; a Spell's `vague` phrase counts for each of that Spell's `terms`, at 0.6 of its score, because it points at several Terms at once. The two are fused by reciprocal rank fusion (`Σ 1/(60+rank)`). Per query you get the top Terms (`rrf`, the `lexical` and `vector` evidence with the phrase that matched) and the three nearest Spells; `combined` fuses all the queries into one list, with each Term's rank per query. Use it to find Terms the English-only neighbours cannot reach, and to see whether a Spell already covers the problem.
4. **Revise.** Merge the draft with the neighbours and vague hits that matched into one pool, each with a `relevance` between 0 and 1 for the problem at hand and, for existing Terms, their `slug`.
5. **`pnpm rank --pool-file pool.json [--c 1.4142] [--lambda 0.7] [--size k]`.** Score is `relevance + c·√(ln(N+1)/(1+n))`, so Terms few Spells have cast get an exploration bonus. The pick is greedy maximal marginal relevance: each next Term maximises `λ·score − (1−λ)·(max cosine to those already picked)`, so near-duplicates are skipped. `nearDuplicates` lists chosen pairs with cosine above 0.9; check them by hand. Items without a `slug` are embedded and treated as `n = 0`.

Each query or pool item: `{"name": "...", "definition": "...", "relevance": 0.8, "slug": "optional-existing-term"}` (`relevance` and `slug` only for `rank`).

**`pnpm concentration`** reports how many casts the most-cast 10% of Terms hold (`top10Share`) and sets `flagged` when that is above 0.5. Paste its output in the Spell PR body, so the Editor sees whether the new Spell keeps casting the same few Terms.

`pnpm embed` computes both indexes, the Terms (English model) and the vague phrases (multilingual model, `vague` key of `embeddings.json`); `pnpm validate` flags a missing or stale phrase vector by hash, without loading a model.

Embeddings only suggest. A neighbour, a vague hit or a rank never adds a Term to a Spell; the Editor decides (ADR 0003, ADR 0007).
