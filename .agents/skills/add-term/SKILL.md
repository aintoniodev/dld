---
name: add-term
description: "Draft one or more Terms (English names, Spanish and English definitions) and open a single PR for Review. Usage: /add-term <name>[, <name>...]"
disable-model-invocation: true
---

Turns a list of names into Candidates for the dictionary and hands them to the Editor in one PR. Read [`docs/style-guide.md`](../../../docs/style-guide.md) in full before drafting. It is the brief for every word you write here. The branch, validation and PR conventions are in [`docs/agents/candidate-pr.md`](../../../docs/agents/candidate-pr.md).

## 1. Parse the names

Split the argument on commas and trim each name. For each one, work out the name and slug the style guide prescribes. The list is ready when every name has a proposed slug and no two share one.

## 2. Check the dictionary

Read every `content/terms/*/meta.yaml`, every English definition and `content/sections.yaml`. For each requested name, decide which case it is:

- **Already a Term:** the name or slug matches an existing Term (case-insensitive), or an existing Term covers the same concept under another name (an acronym, a spelling variant). Leave it out of the run. If the user's request shows something the existing Term lacks, draft that as a `change to Term` Candidate instead.
- **New:** draft it as a `new Term` Candidate.

Then list the link targets for the new Terms: every existing Term each one's definition will mention, plus the other new Terms in this run. Finally, find existing Terms whose English definition mentions a new Term in plain text. Each becomes a `change to Term` Candidate that turns that first mention into a link, in both languages.

The check is done when each requested name is marked new, change or skipped with a reason. When nothing is left to draft, tell the user why and stop; a run with no Candidates opens no PR.

## 3. Branch

Create the run's branch as `docs/agents/candidate-pr.md` describes.

## 4. Draft the Candidates

For each new Term, write `meta.yaml`, then `en.mdx`, then `es.mdx` in `content/terms/<slug>/`, following the style guide section by section, including the optional `replaces:` vague words and `## Check`, and recording the sources you used in `meta.yaml` (research publications as `papers:`, everything else as `sources:` with a `title` and `url`; at least one of the two, each using the Term in exactly this sense) when the Editor's request gives you what they need (a Term that is part of a Spell needs both). Write the Spanish from the concept, after the English, as the guide's Spanish section describes: the Term's name stays in English (never write a Spanish name for it), Terms and would-be Terms stay in English with a Gloss on first use unless linked, and each Spanish link's text contains the target Term's English name. Apply each `change to Term` Candidate as a minimal edit to the existing files.

When several Terms are drafted at once, keep them consistent with each other: the same Glosses for shared jargon, the same notation, and links between them wherever one mentions another.

Drafting is done when every box in the style guide's self-check is ticked for every Candidate. Note in the PR any would-be Term the Spanish text glosses, so the Editor can ask for it.

## 5. Validate, commit, push, open the PR

Follow `docs/agents/candidate-pr.md` from Validate to PR. The run ends with exactly one open PR and its URL given to the user.
