import "server-only";
import { sql } from "drizzle-orm";
import { embedTexts } from "../ai/google";
import { db, kbChunks } from "../db";
import type { CallContext } from "../pricing";
import type { Chunk } from "./chunk";

/** Below this, a question is clearly about something else. Real questions scored 0.61 or more. */
const MIN_SIMILARITY = 0.55;
/** The usual constant for reciprocal rank fusion. */
const RRF_K = 60;

/** Searches by meaning and by exact words, then merges both rankings. Returns the best 5 sections. */
export async function searchKnowledgeBase(query: string, context: CallContext): Promise<Chunk[]> {
  const [embedding] = await embedTexts([query], "RETRIEVAL_QUERY", context);
  const vector = JSON.stringify(embedding);
  // websearch_to_tsquery needs every word to match, so the words are joined with "or" instead.
  const { rows } = await db.execute<{ heading_path: string; content: string; best: number }>(sql`
    with by_meaning as (
      select id, 1 - (embedding <=> ${vector}::vector) as similarity,
        row_number() over (order by embedding <=> ${vector}::vector) as rank
      from ${kbChunks} order by rank limit 10
    ),
    words as (
      select string_agg(quote_literal(lexeme), ' | ')::tsquery as query
      from unnest(to_tsvector('english', ${query.replaceAll("\\", " ")}))
    ),
    by_words as (
      select id, row_number() over (order by ts_rank_cd(tsv, words.query) desc) as rank
      from ${kbChunks}, words where tsv @@ words.query order by rank limit 10
    )
    select c.heading_path, c.content, (select max(similarity) from by_meaning) as best
    from ${kbChunks} c
    left join by_meaning m on m.id = c.id
    left join by_words w on w.id = c.id
    where m.id is not null or w.id is not null
    order by coalesce(1.0 / (${RRF_K}::int + m.rank), 0) + coalesce(1.0 / (${RRF_K}::int + w.rank), 0) desc
    limit 5`);
  if (!rows[0] || rows[0].best < MIN_SIMILARITY) return [];
  return rows.map((row) => ({ headingPath: row.heading_path, content: row.content }));
}
