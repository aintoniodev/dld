// Loads the sentence-embedding model once and embeds texts the way `pnpm embed` does (CLS pooling, normalised,
// rounded to 4 decimals). Shared by `pnpm embed`, `pnpm neighbors` and `pnpm rank`; loads a model, so only scripts use it.
import { pipeline } from "@huggingface/transformers";
import { EMBEDDING_MODEL, roundVector } from "../src/content/embeddings.ts";
import type { Embedder } from "../src/content/spell-tools.ts";

export async function createEmbedder(): Promise<Embedder> {
  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
  return async (texts) => {
    const vectors: number[][] = [];
    for (const text of texts) {
      const output = await extractor(text, { pooling: "cls", normalize: true });
      vectors.push(roundVector(output.tolist()[0] as number[]));
    }
    return vectors;
  };
}
