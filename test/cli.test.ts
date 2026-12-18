import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { EMBEDDING_MODEL, embeddingInputs, serializeEmbeddings } from "../src/content/embeddings.ts";
import { loadDictionary } from "../src/content/index.ts";

const CLI = join(import.meta.dirname, "../src/content/cli.ts");
const VALID = join(import.meta.dirname, "fixtures/valid");

async function validate(dir: string) {
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [CLI, dir]);
    return { code: 0, stdout, stderr };
  } catch (e) {
    const err = e as { code: number; stdout: string; stderr: string };
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

/** Writes an `embeddings.json` whose hashes match `dir`'s Terms, with made-up vectors (the CLI never reads their values). */
async function writeEmbeddings(dir: string) {
  const result = await loadDictionary(dir);
  if (!result.ok) throw new Error("fixture is invalid");
  const terms = Object.fromEntries([...embeddingInputs(result.dictionary)].map(([slug, { hash }]) => [slug, { hash, vector: [0.5, 0.5] }]));
  await writeFile(join(dir, "embeddings.json"), serializeEmbeddings({ model: EMBEDDING_MODEL, dims: 2, terms }));
}

describe("the validate CLI", () => {
  it("exits 0 and summarises valid content", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dld-cli-"));
    try {
      await cp(VALID, dir, { recursive: true });
      await writeEmbeddings(dir);
      const result = await validate(dir);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("3 Terms, 1 Papers, 1 Spells, 1 Connections");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("exits 1 telling the Editor to run pnpm embed when a Term has no embedding, without loading a model", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dld-cli-"));
    try {
      await cp(VALID, dir, { recursive: true });
      const missing = await validate(dir);
      expect(missing.code).toBe(1);
      expect(missing.stderr).toContain("embeddings.json: Missing embeddings.json: run pnpm embed");

      await writeEmbeddings(dir);
      await writeFile(join(dir, "terms/dropout/en.mdx"), (await readFile(join(dir, "terms/dropout/en.mdx"), "utf8")).replace("Dropout zeroes", "Dropout silences"));
      const stale = await validate(dir);
      expect(stale.code).toBe(1);
      expect(stale.stderr).toContain('Embedding of Term "dropout" is stale (its text changed): run pnpm embed');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("exits 1 and prints every error with its file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dld-cli-"));
    try {
      await cp(VALID, dir, { recursive: true });
      await rm(join(dir, "terms/dropout/es.mdx"));
      await rm(join(dir, "terms/softmax/en.mdx"));
      const result = await validate(dir);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("terms/dropout/es.mdx: Missing Spanish (es) version of the Term");
      expect(result.stderr).toContain("terms/softmax/en.mdx: Missing English (en) version of the Term");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
