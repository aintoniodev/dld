// Serves `dist/` under the base path, like the deployed site will be: `node scripts/serve-dist.ts [port]`.
// Anything outside the base path is a 404, so root-relative URLs that forgot the base show up as failures.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const BASE_PATH = "/deeplearningdictionary";
const ROOT = join(import.meta.dirname, "..", "dist");
const port = Number(process.argv[2] ?? 4327);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".json": "application/json",
};

async function fileFor(pathname: string): Promise<string | undefined> {
  if (pathname !== BASE_PATH && !pathname.startsWith(`${BASE_PATH}/`)) return undefined;
  const relative = normalize(decodeURIComponent(pathname.slice(BASE_PATH.length)));
  const path = join(ROOT, relative);
  if (!path.startsWith(ROOT)) return undefined;
  for (const candidate of [path, join(path, "index.html")]) {
    if ((await stat(candidate).catch(() => undefined))?.isFile()) return candidate;
  }
  return undefined;
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  const file = await fileFor(pathname);
  if (!file) {
    res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`Serving dist at http://127.0.0.1:${port}${BASE_PATH}/`));
