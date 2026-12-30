import "server-only";
import { createGoogle } from "@ai-sdk/google";
import { embedMany } from "ai";
import { env } from "../env";
import { estimateTokens } from "../prices";
import { recordCall, type CallContext } from "../pricing";

const google = createGoogle({
  apiKey: env.GEMINI_FDE_TALENT_HUNT_KEY,
  baseURL: `${env.GEMINI_BASE_URL}/v1beta`,
});

/** One model for every step. */
export const model = google(env.GEMINI_MODEL);

export async function embedTexts(
  values: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
  context: CallContext,
): Promise<number[][]> {
  const started = performance.now();
  const { embeddings } = await embedMany({
    model: google.embedding(env.GEMINI_EMBEDDING_MODEL),
    values,
    maxRetries: 1,
    providerOptions: { google: { taskType, outputDimensionality: 768 } },
  });
  await recordCall({
    ...context,
    stage: "kb_embedding",
    model: env.GEMINI_EMBEDDING_MODEL,
    tokens: { input: values.reduce((sum, v) => sum + estimateTokens(v), 0), cached: 0, output: 0 },
    estimated: true,
    latencyMs: performance.now() - started,
  });
  return embeddings;
}
