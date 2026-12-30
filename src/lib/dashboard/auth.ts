import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "../env";
import { cookieOptions, safeEqual, sign, unsign } from "../session";

const COOKIE = "alumnx_dashboard";
const HOURS = 12;

export function correctLogin(user: string, password: string) {
  // Both are always compared, so the time does not tell which one was wrong.
  const checks = [safeEqual(user, env.DASHBOARD_USER), safeEqual(password, env.DASHBOARD_PASSWORD)];
  return checks.every(Boolean);
}

/** The value is the time the login ends, so an old copy of the cookie stops working too. */
export const newLogin = (now = Date.now()) => sign("dashboard", String(now + HOURS * 3_600_000));

export function isValidLogin(cookie: string | undefined, now = Date.now()) {
  return Number(unsign("dashboard", cookie) ?? 0) > now;
}

export async function startLogin() {
  (await cookies()).set(COOKIE, newLogin(), { ...cookieOptions, path: "/dashboard", maxAge: HOURS * 3600 });
}
export async function endLogin() {
  (await cookies()).set(COOKIE, "", { ...cookieOptions, path: "/dashboard", maxAge: 0 });
}

/** Anyone can view the dashboard. Only the team's login can change something. */
export const isLoggedIn = async () => isValidLogin((await cookies()).get(COOKIE)?.value);

/** Called first in every action that changes something. */
export async function requireLogin() {
  if (!(await isLoggedIn())) redirect("/dashboard/login");
}
