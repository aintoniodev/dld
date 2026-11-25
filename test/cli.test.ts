import { execFile } from "node:child_process";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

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

describe("the validate CLI", () => {
  it("exits 0 and summarises valid content", async () => {
    const result = await validate(VALID);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("3 Terms, 1 Papers, 1 Connections");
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
