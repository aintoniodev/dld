# Content lives in the repo and Review happens in pull requests

Every Term, Section and Paper is a file in this repo, and there is no backend or database. An agent skill (`/add-term`, `/read-paper`) writes Candidates as files and opens one pull request per invocation. The Editor's Review is the PR itself: edit or delete files, then merge. Merging to `main` deploys the site. We chose this because there is a single Editor, and git already gives diffs, history and a review UI for free.

## Considered Options

- **Review screen on the public site**: needs auth for the Editor, a database for the Candidate queue, and a server. Rejected as too much infrastructure for one person.
- **Local-only review screen**: still possible later as a nicer front end that writes the same files. It does not replace the PR.
