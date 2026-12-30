import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, llmCalls } from "./db";

/** Every model call in a chat. The screen adds them up by reply or by stage. */
export async function conversationUsage(conversationId: string) {
  return db
    .select({
      messageId: llmCalls.messageId,
      stage: llmCalls.stage,
      inputTokens: llmCalls.inputTokens,
      cachedTokens: llmCalls.cachedTokens,
      outputTokens: llmCalls.outputTokens,
      costUsd: llmCalls.costUsd,
      estimated: llmCalls.estimated,
    })
    .from(llmCalls)
    .where(eq(llmCalls.conversationId, conversationId))
    .orderBy(asc(llmCalls.createdAt));
}

export type UsageRow = Awaited<ReturnType<typeof conversationUsage>>[number];
