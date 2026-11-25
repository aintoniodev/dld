import { defineConfig } from "astro/config";

// The site is served from https://aintonio.dev/deeplearningdictionary (ADR 0002), so every
// asset and link must live under this base path.
export default defineConfig({
  site: "https://aintonio.dev",
  base: "/deeplearningdictionary",
  trailingSlash: "always",
  build: {
    // No inline <style>/<script> blocks: the Worker's CSP only allows inline styles for KaTeX.
    inlineStylesheets: "never",
  },
  vite: {
    // Never inline scripts or assets as data: URIs; the Worker's CSP stays strict.
    build: { assetsInlineLimit: 0 },
  },
  i18n: {
    locales: ["es", "en"],
    defaultLocale: "es",
    routing: { prefixDefaultLocale: false },
  },
});
