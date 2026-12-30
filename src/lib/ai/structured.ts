import "server-only";
import { generateText, Output } from "ai";
import type { z } from "zod";
import type { Stage } from "../db";
import { env } from "../env";
import { recordCall, toTokenCount, type CallContext } from "../pricing";
import { model } from "./google";

/** One model call that returns data in a fixed shape, with its cost recorded. */
export async function generateStructured<T>(options: {
  stage: Stage;
  schema: z.ZodType<T>;
  instructions: string;
  prompt: string;
  context: CallContext;
}): Promise<T> {
  const { stage, schema, instructions, prompt, context } = options;
  const started = performance.now();
  const result = await generateText({
    model,
    instructions,
    prompt,
    output: Output.object({ schema }),
    maxOutputTokens: 2000,
    maxRetries: 1,
    onStepEnd: ({ usage }) =>
      recordCall({
        conversationId: context.conversationId,
        messageId: context.messageId,
        stage,
        model: env.GEMINI_MODEL,
        tokens: toTokenCount(usage),
        latencyMs: performance.now() - started,
      }),
  });
  return result.output;
}
