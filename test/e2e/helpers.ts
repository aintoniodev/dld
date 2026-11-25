import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, resolve } from "node:path";
import { promisify } from "node:util";

export const BASE = "/deeplearningdictionary";
export const FIXTURE = join(import.meta.dirname, "..", "fixtures", "valid");

/** A fresh scratch directory inside the repo (gitignored), because Astro can't move its build output across devices. */
export async function scratchDir(): Promise<string> {
  const parent = join(import.meta.dirname, "..", "..", "test-results");
  await mkdir(parent, { recursive: true });
  return mkdtemp(join(parent, "scratch-"));
}

/** A copy of the valid fixture content that a test is free to break. */
export async function copyFixture(): Promise<string> {
  const dir = join(await scratchDir(), "content");
  await cp(FIXTURE, dir, { recursive: true });
  return dir;
}

/** Runs the production build over `contentDir`, writing the site to `outDir`. */
export async function buildSite(contentDir: string, outDir: string) {
  try {
    await promisify(execFile)("pnpm", ["exec", "astro", "build", "--outDir", outDir], {
      env: { ...process.env, DLD_CONTENT_DIR: contentDir },
    });
    return { ok: true as const, output: "" };
  } catch (e) {
    const { stdout = "", stderr = "" } = e as { stdout?: string; stderr?: string };
    return { ok: false as const, output: `${stdout}\n${stderr}` };
  }
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

/** Serves a built site on a random local port under the base path, like the Worker does but without its headers. */
export async function serveSite(dir: string): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const relative = decodeURIComponent(pathname).slice(BASE.length);
    const file = join(dir, relative.endsWith("/") ? `${relative}index.html` : relative);
    try {
      if (!pathname.startsWith(`${BASE}/`) || !resolve(file).startsWith(resolve(dir))) throw new Error("outside the site");
      const body = await readFile(file);
      response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  return { origin: `http://127.0.0.1:${port}`, close: () => new Promise((done) => server.close(() => done())) };
}
