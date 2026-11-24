<img src="assets/icon.svg" width="64" height="64" alt="">

# DLD

A bilingual (Spanish/English) Deep Learning Dictionary, served at `aintonio.dev/deeplearningdictionary`.
See `GLOSSARY.md` for the domain language and `docs/adr/` for the decisions behind it.

Created in [T3 Code](https://t3.codes).

## Commands

| Command          | What it does                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm dev`       | Astro dev server (under `/deeplearningdictionary`)                                             |
| `pnpm build`     | Builds the static site into `dist/`. Fails if the content has validation errors.               |
| `pnpm preview`   | Serves `dist/` under the base path, like the deployed site                                     |
| `pnpm validate`  | Validates `content/` and prints every error                                                    |
| `pnpm typecheck` | Type-checks the TypeScript                                                                     |
| `pnpm test`      | Vitest: the content module                                                                     |
| `pnpm test:e2e`  | Playwright smoke tests against the production build (run `pnpm exec playwright install chromium` once) |

## Layout

- `content/`: the dictionary's files. Only `src/content/` reads them.
- `src/content/`: the content module (`loadDictionary`) and the validation CLI.
- `src/site/`: what the site does with the Dictionary: loading it for the build (`dictionary.ts`), rendering prose and formulas (`prose.ts`), UI strings (`i18n.ts`).
- `src/pages/`, `src/layouts/`, `src/components/`: Astro pages (Spanish at `/`, English at `/en/`).
- `src/graph/`: the graph and Term panel (React + d3-force). `store.ts` is the public hook API (`openTerm`, `closeTerm`, `setHighlight`); `url.ts` owns `?term=`. Built from `/data/<lang>.json` (`src/pages/data/`).
- `src/scripts/`: the only client-side entry points (language preference, mounting the explorer). No inline scripts.
- `test/e2e/`: Playwright specs. Vitest ignores them.
