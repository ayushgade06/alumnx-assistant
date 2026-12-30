import "server-only";
import { createHash } from "node:crypto";
import { notInArray, sql } from "drizzle-orm";
import { embedTexts } from "../ai/google";
import { db, kbChunks } from "../db";
import { chunkMarkdown } from "./chunk";

const KB_URL =
  "https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/export?format=md";

export type SyncResult = { total: number; embedded: number; removed: number };

/** Stops a broken download from replacing good chunks. */
export function checkDocument(markdown: string) {
  if (markdown.length < 10_000 || !/^# /m.test(markdown)) {
    throw new Error("The Knowledge Base document looks incomplete. The current version was kept.");
  }
}

async function download() {
  const response = await fetch(KB_URL, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  if (!response.ok) throw new Error(`The Knowledge Base could not be downloaded (${response.status}).`);
  const markdown = await response.text();
  checkDocument(markdown);
  return markdown;
}

export function hashChunks(markdown: string) {
  const byHash = new Map(
    chunkMarkdown(markdown).map((chunk) => [createHash("sha256").update(chunk.content).digest("hex"), chunk]),
  );
  return [...byHash].map(([contentHash, chunk], position) => ({ ...chunk, contentHash, position }));
}

/** Embeds only new or changed chunks and removes old ones, in one transaction. */
export async function syncKnowledgeBase(): Promise<SyncResult> {
  const chunks = hashChunks(await download());
  const stored = await db.select({ contentHash: kbChunks.contentHash }).from(kbChunks);
  const known = new Set(stored.map((row) => row.contentHash));
  const added = chunks.filter((chunk) => !known.has(chunk.contentHash));
  const embeddings = added.length
    ? await embedTexts(added.map((c) => c.content), "RETRIEVAL_DOCUMENT", { conversationId: null, messageId: null })
    : [];
  const kept = chunks.filter((chunk) => known.has(chunk.contentHash));

  await db.batch([
    db.delete(kbChunks).where(notInArray(kbChunks.contentHash, chunks.map((c) => c.contentHash))),
    // Every row is touched, so the newest updated_at is the time of the last sync.
    db.update(kbChunks).set({ updatedAt: sql`now()` }),
    ...kept.map((c) =>
      db.update(kbChunks).set({ position: c.position }).where(sql`${kbChunks.contentHash} = ${c.contentHash}`),
    ),
    ...added.map((c, i) => db.insert(kbChunks).values({ ...c, embedding: embeddings[i]! }).onConflictDoNothing()),
  ]);
  return { total: chunks.length, embedded: added.length, removed: known.size - kept.length };
}
