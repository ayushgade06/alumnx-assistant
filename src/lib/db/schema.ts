import { sql } from "drizzle-orm";
import {
  boolean, customType, index, integer, jsonb, numeric, pgEnum, pgTable, pgView, text, timestamp, uuid, vector,
} from "drizzle-orm/pg-core";
import type { UIMessage } from "ai";
import type { Profile } from "../resume/profile";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const STAGES = ["agent", "kb_embedding", "resume_profile", "job_ranking", "insight"] as const;
export const QUESTION_TYPES = [
  "programs_courses", "admissions_cohorts", "jobs", "career_guidance", "about_alumnx", "other",
] as const;
export const SENTIMENTS = ["happy", "neutral", "not_happy"] as const;

export type Stage = (typeof STAGES)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type Sentiment = (typeof SENTIMENTS)[number];

export const stageEnum = pgEnum("stage", STAGES);
export const questionTypeEnum = pgEnum("question_type", QUESTION_TYPES);
export const sentimentEnum = pgEnum("sentiment", SENTIMENTS);
export const roleEnum = pgEnum("role", ["user", "assistant"]);

export const visitors = pgTable("visitors", { id: id(), createdAt: createdAt() });

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    visitorId: uuid().notNull().references(() => visitors.id, { onDelete: "cascade" }),
    title: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.visitorId, t.updatedAt.desc())],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: uuid().notNull().references(() => conversations.id, { onDelete: "cascade" }),
    role: roleEnum().notNull(),
    parts: jsonb().$type<UIMessage["parts"]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.conversationId, t.createdAt)],
);

export const resumes = pgTable(
  "resumes",
  {
    id: id(),
    visitorId: uuid().notNull().references(() => visitors.id, { onDelete: "cascade" }),
    fileName: text().notNull(),
    fileSize: integer().notNull(),
    /** Contact details already removed. Set to null as soon as the profile exists. */
    redactedText: text(),
    profile: jsonb().$type<Profile>(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.visitorId, t.createdAt.desc())],
);

export const kbChunks = pgTable(
  "kb_chunks",
  {
    id: id(),
    position: integer().notNull(),
    headingPath: text().notNull(),
    content: text().notNull(),
    contentHash: text().notNull().unique(),
    embedding: vector({ dimensions: 768 }).notNull(),
    tsv: tsvector().generatedAlwaysAs(sql`to_tsvector('english', content)`),
    updatedAt: updatedAt(),
  },
  (t) => [index().using("gin", t.tsv)],
);

export const llmCalls = pgTable(
  "llm_calls",
  {
    id: id(),
    /** Empty for Knowledge Base syncs, which belong to no chat. */
    conversationId: uuid().references(() => conversations.id, { onDelete: "cascade" }),
    /** The reply this call helped to write. No foreign key: calls are recorded before the reply is saved. */
    messageId: uuid(),
    stage: stageEnum().notNull(),
    model: text().notNull(),
    inputTokens: integer().notNull(),
    cachedTokens: integer().notNull(),
    outputTokens: integer().notNull(),
    costUsd: numeric({ precision: 12, scale: 8, mode: "number" }).notNull(),
    estimated: boolean().notNull().default(false),
    latencyMs: integer().notNull(),
    status: text({ enum: ["ok", "error"] }).notNull().default("ok"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.conversationId), index().on(t.messageId), index().on(t.createdAt)],
);

/** AI Evaluated. */
export const messageInsights = pgTable("message_insights", {
  messageId: uuid().primaryKey().references(() => messages.id, { onDelete: "cascade" }),
  questionType: questionTypeEnum().notNull(),
  sentiment: sentimentEnum().notNull(),
  reason: text().notNull(),
  answered: boolean().notNull(),
  createdAt: createdAt(),
});

/** Human Provided. */
export const feedback = pgTable("feedback", {
  messageId: uuid().primaryKey().references(() => messages.id, { onDelete: "cascade" }),
  value: sentimentEnum().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** One row per counted action. Keys never contain a raw IP address. */
export const rateEvents = pgTable(
  "rate_events",
  { id: id(), key: text().notNull(), createdAt: createdAt() },
  (t) => [index().on(t.key, t.createdAt)],
);

/** The one definition of a reply's sentiment: human feedback wins, and the source is always given. */
export const replySentiment = pgView("reply_sentiment", {
  messageId: uuid().notNull(),
  conversationId: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  sentiment: sentimentEnum(),
  source: text({ enum: ["human", "ai"] }),
}).as(sql`
  select m.id as message_id, m.conversation_id, m.created_at,
    coalesce(f.value, i.sentiment) as sentiment,
    case when f.value is not null then 'human' when i.sentiment is not null then 'ai' end as source
  from messages m
  left join feedback f on f.message_id = m.id
  left join message_insights i on i.message_id = m.id
  where m.role = 'assistant'`);
