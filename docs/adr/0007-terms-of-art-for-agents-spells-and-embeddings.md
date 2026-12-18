# The dictionary is the vocabulary of terms of art for the Editor's coding agents

Deep learning stays the core, but the dictionary now holds any term of art that gives an agent a precise word for something the Editor used to describe vaguely. That adds four Sections (Statistics & Inference, Decision & Search, Vision & Imaging, Visualization & Interaction) and three ideas:

- **Vague words.** Each Term can list, per language, the vague words and phrases it replaces ("más visual", "the model doesn't learn"), as a user would actually say them. Agents search by them.
- **Check.** A Term can carry a Check: the test, measurement or observable that turns the Term into an acceptance criterion. Telling an agent to use a term of art is not enough; the Check says how to tell that it worked.
- **Spells.** Every `/op-spells` run can leave a Spell: a named problem, the user's vague words for it and the Terms cast together to solve it, in `content/spells/<slug>.yaml`. Every Term a Spell lists must have a Check in both languages, so a Spell is always actionable. A Spell is not a Connection: it never draws an edge in the graph, and Terms that share a Spell are linked on their pages only as siblings.

Embeddings of each Term's name, short definition, English definition and English Check are computed offline (`pnpm embed`) and committed to `content/embeddings.json`, keyed by a hash of the embedded text. They only suggest: `pnpm suggest` lists similar Term pairs that are not yet Connections for the Editor to review, and the agent export lists the five most similar Terms. They never create a Connection, so ADR 0003 stands: the graph is still exactly what the English text links. `pnpm validate` fails when a Term has no vector or its hash is stale, comparing hashes only, so CI never loads the model. The site reads the JSON and nothing else at build time.

**Amendment: a multilingual phrase index.** The Term embeddings use an English model over English text, so a user's vague words in Spanish ("sin gracia") never reach a Term whose `replaces` holds them. `content/embeddings.json` therefore has a second index under `vague`: every `replaces` phrase of every Term, in both languages, and every Spell's `vague` phrase, each embedded alone with `Xenova/paraphrase-multilingual-MiniLM-L12-v2` and keyed by a hash of its text. `pnpm vague` searches it, lexically and by vector, and fuses the two rankings. `pnpm embed` computes both indexes; `pnpm validate` flags missing or stale phrase vectors by hash only, so CI still loads no model. These vectors suggest in the same way as the others: a vague hit tells the Editor and the agent which Terms to look at, and never creates a Connection or adds a Term to a Spell.

For agents, the site exports `/llms.txt` (the Terms by Section with their short definitions and vague words, then the Spells) and `/data/terms.json` (every Term and Spell in both languages, with Check, replaces, Connections, Spells and similar Terms).

Privacy follows from the dictionary being public: Spells and Terms are written generally, with no project, client or person names from the runs that produced them.

## Considered Options

- **A separate vocabulary repo for agents**: avoids widening the scope, but the vocabulary needs the same bilingual definitions, Review and Term pages, so it would duplicate the dictionary.
- **Spells as Connections between their Terms**: gives the graph more edges, but a Spell groups Terms by one problem, not by what their definitions say, and would break ADR 0003's single source of Connections.
- **Embeddings that create Connections automatically**: no Editor effort, but the Connections would depend on a model version and could not be explained by reading the text.
- **Computing embeddings at build time**: no committed file, but every build and CI run would download and run a model. A committed file with a hash check costs one command when a Term changes.
