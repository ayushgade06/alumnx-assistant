import "server-only";
import { convertToModelMessages, isStepCount, streamText } from "ai";
import { env } from "../env";
import { recordCall, toTokenCount } from "../pricing";
import { errorLabel } from "./errors";
import { getProfile } from "../resume/store";
import { model } from "./google";
import { systemPrompt } from "./prompt";
import { createTools, shortenOldResults, type ChatMessage, type ToolContext } from "./tools";

const HISTORY_LENGTH = 12;

/** One agent with three tools. `messages` is the conversation so far, ending with the user's new message. */
export async function runAgent(messages: ChatMessage[], context: ToolContext) {
  const recent = messages.slice(-HISTORY_LENGTH);
  const firstUser = recent.findIndex((m) => m.role === "user");
  const tools = createTools(context);
  let started = performance.now();

  return streamText({
    model,
    instructions: systemPrompt(await getProfile(context.visitorId)),
    messages: await convertToModelMessages<ChatMessage>(recent.slice(firstUser).map(shortenOldResults), {
      tools,
      ignoreIncompleteToolCalls: true,
      // The file name often contains the person's name, so it is not sent.
      convertDataPart: (part) =>
        part.type === "data-resume" ? { type: "text", text: "[The user uploaded a resume]" } : undefined,
    }),
    tools,
    stopWhen: isStepCount(5),
    maxOutputTokens: 1200,
    maxRetries: 1,
    onStepStart: () => {
      started = performance.now();
    },
    onStepEnd: ({ usage }) =>
      recordCall({
        conversationId: context.conversationId,
        messageId: context.messageId,
        stage: "agent",
        model: env.GEMINI_MODEL,
        tokens: toTokenCount(usage),
        latencyMs: performance.now() - started,
      }),
    onError: ({ error }) => console.error("Agent failed", errorLabel(error)),
  });
}
