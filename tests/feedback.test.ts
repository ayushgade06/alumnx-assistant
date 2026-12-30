import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// These rules live in the database, so they are tested on the real one, with rows that are removed afterwards.
const hasDatabase = existsSync(".env.local");

describe.skipIf(!hasDatabase)("feedback", async () => {
  if (!hasDatabase) return;
  process.env.DATABASE_URL = parseEnv(readFileSync(".env.local", "utf8")).DATABASE_URL;
  const { db, conversations, messageInsights, messages, replySentiment, visitors } = await import("@/lib/db");
  const { ownsConversation, saveFeedback } = await import("@/lib/chats");
  const [owner, stranger, chat, question, reply] = Array.from({ length: 5 }, () => crypto.randomUUID()) as [string, string, string, string, string];
  const sentiment = async () => (await db.select().from(replySentiment).where(eq(replySentiment.messageId, reply)))[0];

  beforeAll(async () => {
    await db.batch([
      db.insert(visitors).values([{ id: owner }, { id: stranger }]),
      db.insert(conversations).values({ id: chat, visitorId: owner, title: "Automated test" }),
      db.insert(messages).values([
        { id: question, conversationId: chat, role: "user", parts: [] },
        { id: reply, conversationId: chat, role: "assistant", parts: [] },
      ]),
    ]);
  });
  afterAll(async () => {
    await db.delete(conversations).where(eq(conversations.id, chat));
    await db.delete(visitors).where(eq(visitors.id, owner));
    await db.delete(visitors).where(eq(visitors.id, stranger));
  });

  it("shows no sentiment, then the AI value, then the human value with its source", async () => {
    expect(await sentiment()).toMatchObject({ sentiment: null, source: null });
    await db.insert(messageInsights).values({ messageId: reply, questionType: "other", sentiment: "neutral", reason: "test", answered: true });
    expect(await sentiment()).toMatchObject({ sentiment: "neutral", source: "ai" });
    expect(await saveFeedback(owner, reply, "not_happy")).toBe(true);
    expect(await sentiment()).toMatchObject({ sentiment: "not_happy", source: "human" });
    expect(await saveFeedback(owner, reply, "happy")).toBe(true);
    expect(await sentiment()).toMatchObject({ sentiment: "happy", source: "human" });
  });
  it("does not let another visitor rate or open the reply, and rates replies only", async () => {
    expect(await saveFeedback(stranger, reply, "not_happy")).toBe(false);
    expect(await saveFeedback(owner, question, "happy")).toBe(false);
    expect(await ownsConversation(chat, stranger)).toBe(false);
    expect((await sentiment())!.sentiment).toBe("happy");
  });
});
