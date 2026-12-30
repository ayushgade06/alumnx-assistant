import { describe, expect, it } from "vitest";
import { costUsd } from "@/lib/prices";
import { safeEqual, sign, unsign } from "@/lib/session";

describe("cost", () => {
  it("charges cached input at the cached price", () => {
    // 800 x 0.25 + 200 x 0.025 + 100 x 1.5 = 355, per million
    expect(costUsd("gemini-3.1-flash-lite", { input: 1000, cached: 200, output: 100 })).toBeCloseTo(0.000355, 10);
  });
  it("matches the Knowledge Base estimate in the approved email", () => {
    expect(costUsd("gemini-3.1-flash-lite", { input: 5300, cached: 0, output: 270 })).toBeCloseTo(0.00173, 5);
  });
  it("refuses a model without a price", () => {
    expect(() => costUsd("unknown", { input: 1, cached: 0, output: 1 })).toThrow();
  });
});

describe("signed cookies", () => {
  const cookie = sign("visitor", "abc");
  it("accepts its own cookie", () => expect(unsign("visitor", cookie)).toBe("abc"));
  it("rejects a changed value, a changed signature and a missing one", () => {
    expect(unsign("visitor", cookie.replace("abc", "abd"))).toBeNull();
    expect(unsign("visitor", `${cookie.slice(0, -2)}xx`)).toBeNull();
    expect(unsign("visitor", "abc")).toBeNull();
    expect(unsign("visitor", undefined)).toBeNull();
  });
  it("rejects a visitor cookie used for the dashboard", () => expect(unsign("dashboard", cookie)).toBeNull());
  it("compares strings of different lengths", () => {
    expect(safeEqual("a", "a")).toBe(true);
    expect(safeEqual("a", "ab")).toBe(false);
  });
});
