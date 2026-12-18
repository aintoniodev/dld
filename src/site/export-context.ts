import { getRelativeLocaleUrl } from "astro:i18n";
import type { ExportContext } from "./agent-export.ts";

/** Where the export's links point: absolute URLs under the site's base path (`/deeplearningdictionary`). */
export function exportContext(site: URL | undefined): ExportContext {
  const origin = (site ?? new URL("https://aintonio.dev")).origin;
  const absolute = (path: string) => `${origin}${path}`;
  return {
    termUrl: (lang, slug) => absolute(getRelativeLocaleUrl(lang, `terms/${slug}/`)),
    dataUrl: absolute(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/data/terms.json`),
    homeUrl: absolute(getRelativeLocaleUrl("en")),
  };
}
