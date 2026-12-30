<img src="assets/icon.svg" width="64" height="64" alt="">

# Words for the Singularity

*The singularity starts with naming it.*

A bilingual (Spanish/English) dictionary of the exact terms of AI and of what gets built with it, served at `aintonio.dev/singularity`. It began as the Deep Learning Dictionary (`dld`), which the Worker and the browser storage keys are still named after (ADR 0008).
See `GLOSSARY.md` for the domain language and `docs/adr/` for the decisions behind it. The origin of the interface sounds is in `docs/sounds.md`.

Created in [T3 Code](https://t3.codes).

## Commands

| Command          | What it does                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm dev`       | Astro dev server (under `/singularity`)                                             |
| `pnpm build`     | Builds the static site into `dist/`. Fails if the content has validation errors.               |
| `pnpm preview`   | Serves `dist/` with the real Worker (`wrangler dev`), like the deployed site. Run `pnpm build` first |
| `pnpm validate`  | Validates `content/` and prints every error                                                    |
| `pnpm embed`     | Computes the embedding of every Term that is new or changed and writes `content/embeddings.json`. Loads a model (about 34 MB, downloaded on first run), so run it by hand after changing a Term; `pnpm validate` fails until you do |
| `pnpm suggest`   | Lists the most similar Term pairs that are not Connections yet, for the Editor to review. Suggestions never become Connections |
| `pnpm neighbors` | `--query-file <json> [--k 8]`: for each `{name, definition}`, the k nearest Terms by cosine, each with `n`, the number of Spells that cast it. Loads the model; prints JSON. See `docs/agents/spell-tools.md` |
| `pnpm rank`      | `--pool-file <json> [--c 1.4142] [--lambda 0.7] [--size k]`: scores candidate Terms (relevance plus an exploration bonus for rarely cast Terms) and picks by maximal marginal relevance. Prints JSON |
| `pnpm concentration` | How concentrated the Spells' casts are on a few Terms: the share held by the most-cast 10%, flagged above 0.5. Prints JSON |
| `pnpm typecheck` | Type-checks the TypeScript                                                                     |
| `pnpm test`      | Vitest: the content module                                                                     |
| `pnpm test:e2e`  | Builds the site from the fixture dictionary in `test/fixtures/e2e/` (not `content/`) and runs the Playwright tests against it through `wrangler dev` (run `pnpm exec playwright install chromium` once). Set `E2E_PORT` if 4327 is taken, or `E2E_BASE_URL=https://aintonio.dev` to test the live site |

## Layout

- `content/`: the dictionary's files. Only `src/content/` reads them.
- `docs/examples/`: reference entries the style guide points to. They are not part of the dictionary.
- `test/fixtures/`: sample dictionaries for tests. `valid/` is a small one for the content tests; `e2e/` is the fuller one the Playwright specs build the site from.
- `src/content/`: the content module (`loadDictionary`: Terms, Papers, Spells), the embeddings module (hashes, nearest neighbours; pure) and the validation CLI. `src/content/spell-tools.ts` holds the math of `pnpm neighbors`, `pnpm rank` and `pnpm concentration`. `scripts/` holds the CLIs.
- `src/site/`: what the site does with the Dictionary: loading it for the build (`dictionary.ts`), rendering prose and formulas (`prose.ts`), UI strings (`i18n.ts`).
- `src/site/agent-export.ts`: the export for coding agents, served at `/llms.txt` and `/data/terms.json` (ADR 0007).
- `src/pages/`, `src/layouts/`, `src/components/`: Astro pages (Spanish at `/`, English at `/en/`).
- `worker/`: the Cloudflare Worker (`worker/index.ts`), configured by `wrangler.jsonc`.
- `src/graph/`: the 3D graph and Term panel (React + Three.js, ADR 0006). `layout3d.ts` (positions, radii, Section clusters, a Term's 1-hop `neighbourhood`) and `camera3d.ts` (orbit camera, projection, picking) are pure; `scene.ts` draws a layout with Three.js and `GraphCanvas.tsx` mounts it (also meant for the small graph on Term pages); Three.js loads as its own chunk. `store.ts` is the public hook API (`openTerm`, `closeTerm`, `setHighlight`); URL state (`?term=`, `?q=`) lives in `src/site/url-state.ts`. Built from `/data/<lang>.json` (`src/pages/data/`).
- `src/site/how-it-works.ts`, `src/components/HowItWorksPage.astro`: the page at `/how-it-works/` about the idea and the `op-spells` skill. Its example is a real Spell.
- `src/search/`: search. `match.ts` is the pure matching (name and definition, accent-insensitive); `box.ts` wires the search form to the graph through `setHighlight`/`openTerm`. The index is built per language at build time (`src/site/search-index.ts`, served at `/data/search/<lang>.json`).
- `src/scripts/`: the client-side entry points that Astro bundles (language preference, the header's settings menu, mounting the explorer, the Term page's share buttons and small graph, the Papers feed). No inline scripts.
- `public/theme.js`: the one other client entry point. It applies the saved theme (`data-theme`) before first paint, so no other theme flashes first (Colour, white on deep purple, is the default; the old "system" choice maps to it). It has to stay a blocking external script in `<head>` (not a bundled module, which is deferred), so it is not fingerprinted; it shares the `dld-theme` key and values with `src/graph/preferences.ts`.
- `test/e2e/`: Playwright specs. Vitest ignores them. The graph is a WebGL canvas, so the browser runs with software rendering (SwiftShader, set in `playwright.config.ts`); the specs that drive the canvas itself are tagged `@webgl` and can be skipped with `--grep-invert @webgl` if a runner can't render it.

## Hosting and deploy

The dictionary is its own Cloudflare Worker, named `deeplearningdictionary` (ADR 0002). The `aintonio-dev` Worker forwards `/singularity` and `/deeplearningdictionary`, with their subpaths, to it through a service binding, path included, so this Worker sees the full path.

- **Base path.** Astro builds with `base: "/singularity"`, so every link and asset URL carries the base, but the files in `dist/` sit at its root. `worker/index.ts` strips the base from the request path and looks the file up in the static assets. It also adds the missing trailing slash (a `308` that keeps the base and the query) and answers `/` with a redirect to the base. Anything else outside the base is a 404.
- **Former path.** The site lived at `/deeplearningdictionary` until ADR 0008. The Worker answers every path under it with a `308` to the same page under `/singularity`, query included.
- **404.** Unknown paths get `src/pages/404.astro`, with a `404` status.
- **Security headers.** Proxied responses don't get `aintonio.dev`'s `_headers`, so the Worker sets its own on every response (`SECURITY_HEADERS` in `worker/index.ts`): a CSP with `default-src 'none'`, scripts only from `'self'`, `style-src 'self' 'unsafe-inline'` (KaTeX writes inline `style=` attributes) and `frame-ancestors 'none'`, plus HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` and COOP. `test/e2e/worker.spec.ts` asserts them against the running Worker. If the site ever needs another origin or an inline script, change the CSP there on purpose.
- **Deploy.** `.github/workflows/deploy.yml` runs on every push to `main`: install, typecheck, test, validate, build, then `wrangler deploy`. The Worker has no public URL of its own: it is reached only through aintonio.dev (ADR 0002).

### One-time setup (Editor)

Add two repository secrets (Settings → Secrets and variables → Actions):

| Secret                  | Value                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | An API token with the **Workers Scripts: Edit** permission on the account (Account → Workers Scripts → Edit). Create it at dash.cloudflare.com → My Profile → API Tokens → Create Token. |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account ID (Workers & Pages overview, right-hand sidebar).                           |

Nothing else is needed: the first deploy creates the Worker. The `aintonio.dev` Worker's service binding points at the Worker by name, so it must stay `deeplearningdictionary`.
