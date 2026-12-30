import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { ChatMessage } from "./ai/tools";
import { conversations, db, feedback, messages, type Sentiment } from "./db";

/** Every query here is limited to one visitor. */
export async function ownsConversation(id: string, visitorId: string) {
  const [row] = await db.select({ owner: conversations.visitorId }).from(conversations).where(eq(conversations.id, id));
  return row ? row.owner === visitorId : null;
}

export async function loadMessages(conversationId: string): Promise<ChatMessage[]> {
  const rows = await db
    .select({ message: messages, feedback: feedback.value })
    .from(messages)
    .leftJoin(feedback, eq(feedback.messageId, messages.id))
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));
  return rows.map(({ message, feedback }) => ({
    id: message.id,
    role: message.role,
    parts: message.parts as ChatMessage["parts"],
    metadata: { createdAt: message.createdAt.toISOString(), feedback: feedback ?? undefined },
  }));
}

export type ChatSummary = { id: string; title: string; lastMessage: string; updatedAt: string };

export async function listChats(visitorId: string): Promise<ChatSummary[]> {
  const rows = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      updatedAt: conversations.updatedAt,
      lastMessage: sql<string | null>`(
        select left(string_agg(part->>'text', ' '), 120)
        from (select parts from ${messages} m where m.conversation_id = ${sql.raw('"conversations"."id"')}
              order by m.created_at desc limit 1) last,
          jsonb_array_elements(last.parts) part
        where part->>'type' = 'text')`,
    })
    .from(conversations)
    .where(eq(conversations.visitorId, visitorId))
    .orderBy(desc(conversations.updatedAt))
    .limit(100);
  return rows.map((r) => ({ ...r, lastMessage: r.lastMessage ?? "", updatedAt: r.updatedAt.toISOString() }));
}

export async function deleteChat(id: string, visitorId: string) {
  const deleted = await db
    .delete(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.visitorId, visitorId)))
    .returning({ id: conversations.id });
  return deleted.length > 0;
}

/** Human Provided feedback, only for a reply in the visitor's own chat. Rating again changes the choice. */
export async function saveFeedback(visitorId: string, messageId: string, value: Sentiment) {
  const [reply] = await db
    .select({ id: messages.id })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(and(eq(messages.id, messageId), eq(messages.role, "assistant"), eq(conversations.visitorId, visitorId)));
  if (!reply) return false;
  await db
    .insert(feedback)
    .values({ messageId, value })
    .onConflictDoUpdate({ target: feedback.messageId, set: { value, updatedAt: new Date() } });
  return true;
}
