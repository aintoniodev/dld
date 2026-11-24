import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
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
