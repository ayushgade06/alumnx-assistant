import { expect, it } from "vitest";
import { correctLogin, isValidLogin, newLogin } from "@/lib/dashboard/auth";
import { sign } from "@/lib/session";

it("accepts only the right username and password together", () => {
  expect(correctLogin("tester", "password-for-tests")).toBe(true);
  expect(correctLogin("tester", "wrong")).toBe(false);
  expect(correctLogin("wrong", "password-for-tests")).toBe(false);
  expect(correctLogin("", "")).toBe(false);
});

it("ends a login after 12 hours and refuses a changed or borrowed cookie", () => {
  const start = 1_000_000;
  const cookie = newLogin(start);
  expect(isValidLogin(cookie, start + 11 * 3_600_000)).toBe(true);
  expect(isValidLogin(cookie, start + 13 * 3_600_000)).toBe(false);
  expect(isValidLogin(`9${cookie}`, start)).toBe(false);
  expect(isValidLogin(sign("visitor", "99999999999999"), start)).toBe(false);
  expect(isValidLogin(undefined, start)).toBe(false);
});
