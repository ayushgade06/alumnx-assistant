import "server-only";
import type { LanguageModelUsage } from "ai";
import { db, llmCalls, type Stage } from "./db";
import { costUsd, type TokenCount } from "./prices";

export type CallContext = { conversationId: string | null; messageId: string | null };

export const toTokenCount = (usage: LanguageModelUsage): TokenCount => ({
  input: usage.inputTokens ?? 0,
  cached: usage.inputTokenDetails?.cacheReadTokens ?? 0,
  output: usage.outputTokens ?? 0,
});

/** Records one model call. Every model call in the app goes through here. Never throws. */
export async function recordCall(call: CallContext & {
  stage: Stage;
  model: string;
  tokens: TokenCount;
  latencyMs: number;
  estimated?: boolean;
  status?: "ok" | "error";
}) {
  const { tokens, latencyMs, ...rest } = call;
  try {
    await db.insert(llmCalls).values({
      ...rest,
      inputTokens: tokens.input,
      cachedTokens: tokens.cached,
      outputTokens: tokens.output,
      costUsd: costUsd(call.model, tokens),
      latencyMs: Math.round(latencyMs),
    });
  } catch (error) {
    console.error("Could not record a model call", call.stage, error instanceof Error ? error.name : "");
  }
}
