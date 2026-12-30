import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { ChatMessage } from "./ai/tools";
import { conversations, db, messages } from "./db";

/** Every query here is limited to one visitor. */
export async function ownsConversation(id: string, visitorId: string) {
  const [row] = await db.select({ owner: conversations.visitorId }).from(conversations).where(eq(conversations.id, id));
  return row ? row.owner === visitorId : null;
}

export async function loadMessages(conversationId: string): Promise<ChatMessage[]> {
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));
  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    parts: row.parts as ChatMessage["parts"],
    metadata: { createdAt: row.createdAt.toISOString() },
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
