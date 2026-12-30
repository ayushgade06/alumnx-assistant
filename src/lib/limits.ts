import "server-only";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, rateEvents } from "./db";
import { hashIp } from "./session";

type Limit = { key: string; max: number; minutes: number };

const DAY = 24 * 60;

/** Returns false when any limit is reached. Otherwise counts this action. */
export async function allow(limits: Limit[]): Promise<boolean> {
  const counts = await Promise.all(
    limits.map(({ key, minutes }) =>
      db
        .select({ used: count() })
        .from(rateEvents)
        .where(and(eq(rateEvents.key, key), gt(rateEvents.createdAt, sql`now() - ${minutes}::int * interval '1 minute'`))),
    ),
  );
  if (limits.some(({ max }, i) => counts[i]![0]!.used >= max)) return false;
  await db.insert(rateEvents).values([...new Set(limits.map((l) => l.key))].map((key) => ({ key })));
  return true;
}

export async function clientIpHash() {
  const h = await headers();
  return hashIp(h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown");
}

export const chatLimits = (visitorId: string, ipHash: string): Limit[] => [
  { key: `chat:visitor:${visitorId}`, max: 8, minutes: 1 },
  { key: `chat:visitor:${visitorId}`, max: 60, minutes: DAY },
  { key: `chat:ip:${ipHash}`, max: 120, minutes: DAY },
];
