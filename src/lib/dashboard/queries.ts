import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db, type QuestionType, type Sentiment, type Stage } from "../db";

export const RANGES = { "7": "7 days", "30": "30 days", all: "All time" } as const;
export type Range = keyof typeof RANGES;
export const PAGE_SIZE = 25;

export type Source = "human" | "ai";
type Rows<T> = Promise<T[]>;
const query = async <T>(text: SQL): Rows<T> => (await db.execute(text)).rows as T[];

/** Days begin at midnight in India. "7 days" is today and the six days before it. */
const since = (range: Range) =>
  range === "all"
    ? sql`'-infinity'::timestamptz`
    : sql`(date_trunc('day', now() at time zone 'Asia/Kolkata') - ${Number(range) - 1}::int * interval '1 day') at time zone 'Asia/Kolkata'`;

/** Every total on the dashboard. All of them are counted by the database. */
export async function dashboardData(range: Range, page: number) {
  const start = since(range);
  const [totals, types, moods, days, stages, kinds, unanswered, chats, kb] = await Promise.all([
    query<{ conversations: number; questions: number; input: number; output: number; cost: number }>(sql`
      select count(distinct conversation_id)::int as conversations, count(*)::int as questions,
        (select coalesce(sum(input_tokens), 0)::float8 from llm_calls where created_at >= ${start}) as input,
        (select coalesce(sum(output_tokens), 0)::float8 from llm_calls where created_at >= ${start}) as output,
        (select coalesce(sum(cost_usd), 0)::float8 from llm_calls where created_at >= ${start}) as cost
      from messages where role = 'user' and created_at >= ${start}`),
    query<{ type: QuestionType | null; count: number }>(sql`
      select i.question_type as type, count(*)::int as count
      from messages m left join message_insights i on i.message_id = m.id
      where m.role = 'assistant' and m.created_at >= ${start} group by 1 order by 1 is null, 2 desc`),
    query<{ source: Source | null; sentiment: Sentiment | null; count: number }>(sql`
      select source, sentiment, count(*)::int as count from reply_sentiment where created_at >= ${start} group by 1, 2`),
    query<{ day: string; tokens: number; cost: number }>(sql`
      with calls as (
        select (created_at at time zone 'Asia/Kolkata')::date as day, sum(input_tokens + output_tokens) as tokens, sum(cost_usd) as cost
        from llm_calls where created_at >= ${start} group by 1)
      select to_char(d, 'YYYY-MM-DD') as day, coalesce(c.tokens, 0)::float8 as tokens, coalesce(c.cost, 0)::float8 as cost
      from generate_series((select min(day) from calls), (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d
      left join calls c on c.day = d::date order by d`),
    query<{ stage: Stage; calls: number; cost: number }>(sql`
      select stage, count(*)::int as calls, sum(cost_usd)::float8 as cost from llm_calls
      where created_at >= ${start} group by 1 order by 3 desc`),
    query<{ kind: "kb" | "search" | "resume"; replies: number; cost: number }>(sql`
      select kind, count(*)::int as replies, avg(cost)::float8 as cost from (
        select case when m.parts @> '[{"type":"tool-match_resume"}]' then 'resume'
                    when m.parts @> '[{"type":"tool-search_jobs"}]' then 'search'
                    when m.parts @> '[{"type":"tool-search_knowledge_base"}]' then 'kb' end as kind,
          (select sum(cost_usd) from llm_calls c where c.message_id = m.id) as cost
        from messages m where m.role = 'assistant' and m.created_at >= ${start}) r
      where kind is not null group by 1`),
    query<{ conversation_id: string; question: string | null; created_at: string }>(sql`
      select m.conversation_id, q.question, m.created_at::text
      from messages m join message_insights i on i.message_id = m.id and not i.answered
      left join lateral (
        select (select string_agg(p->>'text', ' ') from jsonb_array_elements(u.parts) p where p->>'type' = 'text') as question
        from messages u where u.conversation_id = m.conversation_id and u.role = 'user' and u.created_at < m.created_at
        order by u.created_at desc limit 1) q on true
      where m.created_at >= ${start} order by m.created_at desc limit 20`),
    query<{
      id: string; title: string; updated_at: string; questions: number; sentiment: Sentiment | null; source: Source | null;
      input: number; output: number; cost: number; total: number;
    }>(sql`
      select c.id, c.title, c.updated_at::text, count(*) over ()::int as total,
        (select count(*)::int from messages m where m.conversation_id = c.id and m.role = 'user') as questions,
        s.sentiment, s.source, u.input, u.output, u.cost
      from conversations c
      left join lateral (
        select sentiment, source from reply_sentiment r where r.conversation_id = c.id and sentiment is not null
        order by source = 'human' desc, created_at desc limit 1) s on true
      left join lateral (
        select coalesce(sum(input_tokens), 0)::float8 as input, coalesce(sum(output_tokens), 0)::float8 as output,
          coalesce(sum(cost_usd), 0)::float8 as cost from llm_calls l where l.conversation_id = c.id) u on true
      where exists (select 1 from messages m where m.conversation_id = c.id and m.created_at >= ${start})
      order by c.updated_at desc limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`),
    query<{ chunks: number; synced: string | null }>(sql`select count(*)::int as chunks, max(updated_at)::text as synced from kb_chunks`),
  ]);
  return { totals: totals[0]!, types, moods, days, stages, kinds, unanswered, chats, kb: kb[0]! };
}

/** What the measuring step said about each reply of one chat. */
export async function chatInsights(conversationId: string) {
  return query<{
    message_id: string; sentiment: Sentiment | null; source: Source | null; reason: string | null; type: QuestionType | null;
    input: number; output: number; cost: number;
  }>(sql`
    select s.message_id, s.sentiment, s.source, i.reason, i.question_type as type, u.input, u.output, u.cost
    from reply_sentiment s left join message_insights i on i.message_id = s.message_id
    left join lateral (
      select coalesce(sum(input_tokens), 0)::float8 as input, coalesce(sum(output_tokens), 0)::float8 as output,
        coalesce(sum(cost_usd), 0)::float8 as cost from llm_calls l where l.message_id = s.message_id) u on true
    where s.conversation_id = ${conversationId}`);
}
