// The dictionary's Worker: serves the Astro build under /singularity and sets every
// security header itself, because responses proxied through aintonio.dev don't get its `_headers`.

const BASE_PATH = "/singularity";

/** Where the site lived until ADR 0008. Its links stay good: each one redirects to the same page under `BASE_PATH`. */
const FORMER_BASE_PATH = "/deeplearningdictionary";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** `style-src 'unsafe-inline'` is for KaTeX's inline `style=` attributes. Scripts stay strictly external. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self'",
  "media-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

/** Astro fingerprints everything under `_astro/`, so those files never change. */
const IMMUTABLE_ASSETS = `${BASE_PATH}/_astro/`;

/**
 * What counts as a file request. A dot in the last segment isn't enough: Term-like paths such as
 * `terms/v1.0` have one too and are pages. Add an extension here when the build starts emitting one.
 */
const ASSET_EXTENSION =
  /\.(?:html|js|mjs|css|json|map|txt|xml|webmanifest|svg|ico|png|jpe?g|gif|webp|avif|woff2?|ttf|otf|mp3|ogg|wav|mp4|webm)$/i;

function redirect(location: string): Response {
  return new Response(null, { status: 308, headers: { Location: location } });
}

/** The 404 page, served with a 404 status. */
async function notFound(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL("/__not-found__", request.url), { headers: request.headers }));
  return new Response(page.body, { status: 404, headers: page.headers });
}

const isUnder = (base: string, pathname: string) => pathname === base || pathname.startsWith(`${base}/`);

/** The path with the trailing slash every page has; files are left alone. */
const withTrailingSlash = (pathname: string) => (pathname.endsWith("/") || ASSET_EXTENSION.test(pathname) ? pathname : `${pathname}/`);

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  if (pathname === "/") return redirect(`${BASE_PATH}/${url.search}`);
  if (isUnder(FORMER_BASE_PATH, pathname)) {
    return redirect(`${withTrailingSlash(BASE_PATH + pathname.slice(FORMER_BASE_PATH.length))}${url.search}`);
  }
  if (!isUnder(BASE_PATH, pathname)) return notFound(request, env);

  // `/singularity/en` -> `/singularity/en/`. Done here, not by the assets layer,
  // because it only knows the path with the base stripped and its redirects would lose the base.
  const page = withTrailingSlash(pathname);
  if (page !== pathname) return redirect(`${page}${url.search}`);

  const assetUrl = new URL(url);
  assetUrl.pathname = pathname.slice(BASE_PATH.length) || "/";

  // The 404 page is only ever served as a 404, never as a page of its own.
  if (/^\/404(\.html|\/)?$/.test(assetUrl.pathname)) return notFound(request, env);

  const response = await env.ASSETS.fetch(new Request(assetUrl, request));

  const location = response.headers.get("Location");
  if (location?.startsWith("/")) {
    const rewritten = new Response(response.body, response);
    rewritten.headers.set("Location", `${BASE_PATH}${location}`);
    return rewritten;
  }
  return response;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const upstream = await route(request, env);
    const response = new Response(upstream.body, upstream);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
    if (response.status === 200 && new URL(request.url).pathname.startsWith(IMMUTABLE_ASSETS)) {
      response.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    }
    return response;
  },
};
