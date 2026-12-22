# Serve the dictionary from its own Worker, proxied by aintonio.dev

> The path is `/singularity` since ADR 0008; `/deeplearningdictionary` redirects to it.

The site lives at `aintonio.dev/deeplearningdictionary`, but it builds and deploys as its own Cloudflare Worker from this repo. The `aintonio-dev` Worker adds `/deeplearningdictionary*` to `run_worker_first` and forwards those requests through a service binding. This follows the same pattern that `aintonio.dev` already uses for `/recursos`. It keeps both repos and their deploys independent. It also lets the dictionary send its own CSP. The static-asset CSP in `aintonio.dev` (`style-src 'self'`) would block the inline `style=` attributes that KaTeX emits.

## Considered Options

- **Build the dictionary into `aintonio.dev`'s `dist/`**: a single deploy, but it couples the two repos and inherits the strict CSP.
- **A Cloudflare route `aintonio.dev/deeplearningdictionary*` straight to this Worker**: avoids touching `aintonio.dev`, but it may conflict with the custom domain binding of the whole host. Unverified, so not relied on.

## Consequences

The proxy in `aintonio.dev` is a one-time change. Responses it forwards do not get `aintonio.dev`'s `_headers`, so this Worker must set every security header itself. The Astro build must use `base: '/deeplearningdictionary'`.
