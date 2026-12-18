// Loads a sentence-embedding model once and embeds texts the way `pnpm embed` does (normalised, rounded to 4 decimals).
// The Term index uses CLS pooling; the vague-phrase index uses mean pooling. Shared by `pnpm embed`, `pnpm neighbors`,
// `pnpm rank` and `pnpm vague`; loads a model, so only scripts use it.
import { pipeline } from "@huggingface/transformers";
import { EMBEDDING_MODEL, VAGUE_EMBEDDING_MODEL, roundVector } from "../src/content/embeddings.ts";
import type { Embedder } from "../src/content/spell-tools.ts";

async function load(model: string, pooling: "cls" | "mean"): Promise<Embedder> {
  const extractor = await pipeline("feature-extraction", model, { dtype: "q8" });
  return async (texts) => {
    const vectors: number[][] = [];
    for (const text of texts) {
      const output = await extractor(text, { pooling, normalize: true });
      vectors.push(roundVector(output.tolist()[0] as number[]));
    }
    return vectors;
  };
}

/** The English Term model (CLS pooling). */
export function createEmbedder(): Promise<Embedder> {
  return load(EMBEDDING_MODEL, "cls");
}

/** The multilingual model for single vague phrases (mean pooling). */
export function createVagueEmbedder(): Promise<Embedder> {
  return load(VAGUE_EMBEDDING_MODEL, "mean");
}
