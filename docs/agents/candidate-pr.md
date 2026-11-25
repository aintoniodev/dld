# Candidate PRs

How a skill hands its Candidates to the Editor for Review: one branch, one PR. `/add-term` and `/read-paper` both end here. The Editor alone merges, so a run ends at an open PR.

## Branch

Start the branch before writing any file, from the latest `main`:

```sh
git fetch origin main
git switch -c <branch> origin/main
```

Name it after the run: `add-term/<slug>-<slug>` with the new slugs (cap at three, then `-and-more`), or `read-paper/<paper-slug>`. When the branch name is taken, add `-2`.

## Validate

Run `pnpm validate` after the Candidates are written. It checks every Term, link (including that each Spanish link's text contains the target Term's English name), Paper, Section and formula. Fix each error it reports in the Candidate files and run it again. The step is done when it exits 0.

## Commit and push

Stage only `content/` and commit with the PR's title as the message, for example `Add Terms: learning rate, loss function` or `Read paper: Attention Is All You Need`. Then push the run's branch:

```sh
git push -u origin <branch>
```

The push target is always the run's own branch. `main` changes only through the Editor's merge.

## PR

Open exactly one PR per run, from the run's branch into `main`:

```sh
gh pr create --base main --head <branch> --title "<title>" --body-file <file>
```

Title: `Add Terms: <name>, <name>` or `Read paper: <paper title>`. Body:

```md
## Candidates

| Candidate | Kind | Rationale |
|---|---|---|
| `learning-rate` | new Term | Every training section in papers sets one, and Gradient descent depends on it. |
| `gradient-descent` | change to Term | Links the new Learning rate Term from its definition. |

## Notes for Review

- <jargon the Spanish text keeps in English with a Gloss that has no Term yet, so the Editor can ask for it with `/add-term`>
- <judgement calls the Editor should check: Section choice, a skipped duplicate, a Term left unlinked>

`pnpm validate` passes.
```

- **Candidate:** one row per Paper, Section or Term the run touches, keyed by slug.
- **Kind:** exactly one of `new Paper`, `new Section`, `new Term` or `change to Term`.
- **Rationale:** one line saying why this Candidate earns a place, or what the change fixes.
- **Notes for Review:** leave the heading out when there is nothing to note.

The run is done when the PR is open. Give the user its URL.
