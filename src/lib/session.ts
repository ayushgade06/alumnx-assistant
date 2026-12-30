import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { db, visitors } from "./db";
import { env } from "./env";

const VISITOR_COOKIE = "alumnx_visitor";
const ONE_YEAR = 60 * 60 * 24 * 365;

export const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

const hmac = (purpose: string, value: string) =>
  createHmac("sha256", env.SESSION_SECRET).update(`${purpose}:${value}`).digest("base64url");

/** `purpose` keeps a value signed for one use from being accepted for another. */
export const sign = (purpose: string, value: string) => `${value}.${hmac(purpose, value)}`;

export function unsign(purpose: string, signed: string | undefined): string | null {
  const dot = signed?.lastIndexOf(".") ?? -1;
  if (!signed || dot < 1) return null;
  const value = signed.slice(0, dot);
  return safeEqual(signed.slice(dot + 1), hmac(purpose, value)) ? value : null;
}

/** Constant-time comparison. Hashing first hides the length as well. */
export function safeEqual(a: string, b: string) {
  const digest = (s: string) => createHmac("sha256", env.SESSION_SECRET).update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** A salted hash, so an IP address is never stored. */
export const hashIp = (ip: string) => hmac("ip", ip);

export async function getVisitorId(): Promise<string | null> {
  const value = unsign("visitor", (await cookies()).get(VISITOR_COOKIE)?.value);
  return z.uuid().safeParse(value).data ?? null;
}

/** Only for route handlers and actions, because it may set the cookie. */
export async function ensureVisitorId(): Promise<string> {
  const existing = await getVisitorId();
  if (existing) return existing;
  const [visitor] = await db.insert(visitors).values({}).returning();
  (await cookies()).set(VISITOR_COOKIE, sign("visitor", visitor!.id), { ...cookieOptions, maxAge: ONE_YEAR });
  return visitor!.id;
}
