# Candidate PRs

How a skill hands its Candidates to the Editor for Review: one branch, one PR. `/add-term`, `/read-paper` and `/add-spell` all end here. The Editor alone merges, so a run ends at an open PR.

## Branch

Start the branch before writing any file, from the latest `main`:

```sh
git fetch origin main
git switch -c <branch> origin/main
```

Name it after the run: `add-term/<slug>-<slug>` with the new slugs (cap at three, then `-and-more`), `read-paper/<paper-slug>`, or `add-spell/<spell-slug>`. When the branch name is taken, add `-2`.

## Validate

Run `pnpm embed` first when the run added or changed a Term: it computes the embeddings of the new and changed Terms and writes `content/embeddings.json` (the first run downloads a 34 MB model). Then run `pnpm validate`. It checks every Term (including `replaces:` and `## Check`), link (including that each Spanish link's text contains the target Term's English name), Paper, Spell, Section, formula and that every Term has a current embedding. Fix each error it reports in the Candidate files and run it again; when it says to run `pnpm embed`, do. The step is done when it exits 0.

## Commit and push

Stage only `content/` (which includes `content/embeddings.json`) and commit with the PR's title as the message, for example `Add Terms: learning rate, loss function`, `Read paper: Attention Is All You Need` or `Add Spell: Make a stats screen feel alive`. Then push the run's branch:

```sh
git push -u origin <branch>
```

The push target is always the run's own branch. `main` changes only through the Editor's merge.

## PR

Open exactly one PR per run, from the run's branch into `main`:

```sh
gh pr create --base main --head <branch> --title "<title>" --body-file <file>
```

Title: `Add Terms: <name>, <name>`, `Read paper: <paper title>` or `Add Spell: <spell name>`. Body:

```md
## Candidates

| Candidate | Kind | Rationale |
|---|---|---|
| `learning-rate` | new Term | Every training section in papers sets one, and Gradient descent depends on it. |
| `gradient-descent` | change to Term | Links the new Learning rate Term from its definition. |
| `make-a-stats-screen-feel-alive` | new Spell | Casts Glyph and Juice together for a flat screen of numbers. |

## Notes for Review

- <jargon the Spanish text keeps in English with a Gloss that has no Term yet, so the Editor can ask for it with `/add-term`>
- <judgement calls the Editor should check: Section choice, a skipped duplicate, a Term left unlinked>

`pnpm embed` and `pnpm validate` pass.
```

- **Candidate:** one row per Paper, Section, Spell or Term the run touches, keyed by slug.
- **Kind:** exactly one of `new Paper`, `new Section`, `new Spell`, `new Term` or `change to Term`.
- **Rationale:** one line saying why this Candidate earns a place, or what the change fixes.
- **Notes for Review:** leave the heading out when there is nothing to note.

The run is done when the PR is open. Give the user its URL.
