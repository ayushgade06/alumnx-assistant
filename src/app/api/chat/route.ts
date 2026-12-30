import { createUIMessageStream, createUIMessageStreamResponse, toUIMessageStream } from "ai";
import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { runAgent } from "@/lib/ai/agent";
import { friendlyError } from "@/lib/ai/errors";
import { evaluateReply } from "@/lib/ai/insight";
import type { ChatMessage } from "@/lib/ai/tools";
import { loadMessages, ownsConversation } from "@/lib/chats";
import { conversations, db, messages, resumes } from "@/lib/db";
import { allow, chatLimits, clientIpHash } from "@/lib/limits";
import { ensureVisitorId } from "@/lib/session";

export const maxDuration = 60;

const bodySchema = z.object({
  conversationId: z.uuid(),
  message: z.object({
    id: z.uuid(),
    text: z.string().trim().min(1).max(2000),
    resumeId: z.uuid().optional(),
  }),
});

const problem = (status: number, message: string) => new Response(message, { status });
const shorten = (text: string) => (text.length > 60 ? `${text.slice(0, 57).trimEnd()}...` : text);

export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return problem(400, "Please write a message of up to 2,000 characters.");
  const { conversationId, message } = body.data;

  const visitorId = await ensureVisitorId();
  const owned = await ownsConversation(conversationId, visitorId);
  if (owned === false) return problem(404, "This chat was not found.");
  if (!(await allow(chatLimits(visitorId, await clientIpHash())))) {
    return problem(429, "You have sent a lot of messages. Please wait a little and try again.");
  }

  const parts: ChatMessage["parts"] = [{ type: "text", text: message.text }];
  if (message.resumeId) {
    const [resume] = await db
      .select({ fileName: resumes.fileName, fileSize: resumes.fileSize })
      .from(resumes)
      .where(and(eq(resumes.id, message.resumeId), eq(resumes.visitorId, visitorId)));
    if (!resume) return problem(404, "This resume was not found. Please upload it again.");
    parts.unshift({ type: "data-resume", data: { resumeId: message.resumeId, ...resume } });
  }

  // Saved before the model is called. A retry sends the same id, so nothing is duplicated.
  await db
    .insert(conversations)
    .values({ id: conversationId, visitorId, title: shorten(message.text) })
    .onConflictDoUpdate({ target: conversations.id, set: { updatedAt: new Date() } });
  await db.insert(messages).values({ id: message.id, conversationId, role: "user", parts }).onConflictDoNothing();
  const history = await loadMessages(conversationId);
  if (history.at(-1)?.id !== message.id) {
    return problem(409, "This message already has a reply. Please refresh the page.");
  }

  const replyId = crypto.randomUUID();
  let failed = false;
  let savedReply: ChatMessage | null = null;
  const onError = (error: unknown) => {
    failed = true;
    return friendlyError(error);
  };

  const stream = createUIMessageStream<ChatMessage>({
    originalMessages: history,
    onError,
    execute: async ({ writer }) => {
      writer.write({ type: "start", messageId: replyId, messageMetadata: { createdAt: new Date().toISOString() } });
      const result = await runAgent(history, {
        conversationId,
        messageId: replyId,
        visitorId,
        status: (text) => writer.write({ type: "data-status", data: { text }, transient: true }),
      });
      writer.merge(toUIMessageStream({ stream: result.stream, sendStart: false, sendReasoning: false, onError }));
    },
    onEnd: async ({ responseMessage }) => {
      if (failed || !responseMessage.parts.some((part) => part.type === "text" && part.text)) return;
      await db.insert(messages).values({ id: replyId, conversationId, role: "assistant", parts: responseMessage.parts });
      savedReply = responseMessage;
    },
  });

  // The second copy is always read to the end, so the reply is saved even if the user closes the tab.
  const [toBrowser, toServer] = stream.tee();
  after(async () => {
    const reader = toServer.getReader();
    while (!(await reader.read()).done);
    if (savedReply) await evaluateReply([...history, savedReply], { conversationId, messageId: replyId });
  });

  return createUIMessageStreamResponse({ stream: toBrowser });
}
