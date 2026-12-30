import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chunkMarkdown } from "@/lib/kb/chunk";
import { checkDocument, hashChunks } from "@/lib/kb/sync";
import { estimateTokens } from "@/lib/prices";

const markdown = readFileSync("tests/fixtures/knowledge-base.md", "utf8");
const chunks = chunkMarkdown(markdown);
const withAll = (...parts: string[]) => chunks.filter((c) => parts.every((p) => c.content.includes(p)));

describe("Knowledge Base chunks", () => {
  it("keeps both plans and both fees together", () => {
    expect(withAll("The two plans", "₹20,060", "₹25,000", "Placement training").length).toBeGreaterThan(0);
  });
  it("keeps the dates and topics of week 6 together", () => {
    expect(withAll("Week 6", "Feb 22 – Feb 26, 2027", "Model Context Protocol").length).toBe(1);
  });
  it("starts every chunk with its heading path, without heading numbers", () => {
    for (const c of chunks) {
      expect(c.content.startsWith(c.headingPath.split("\n")[0]!)).toBe(true);
      expect(c.headingPath).not.toMatch(/(^|> )\d+\./m);
    }
    expect(chunks.some((c) => c.headingPath.includes("Our programs and curriculum > AI FDE Accelerator > The two plans"))).toBe(true);
  });
  it("has no chunk over 450 tokens and no Markdown left", () => {
    for (const c of chunks) {
      expect(estimateTokens(c.content)).toBeLessThanOrEqual(450);
      expect(c.content).not.toMatch(/\||\*\*|\\_|\\\.|data:image/);
    }
  });
  it("reads the contact table as pairs", () => {
    expect(withAll("Email: support@alumnx.com", "Website: alumnx.com").length).toBe(1);
  });
  it("gives the same hashes on a second run, so nothing is embedded again", () => {
    const first = hashChunks(markdown).map((c) => c.contentHash);
    expect(hashChunks(markdown).map((c) => c.contentHash)).toEqual(first);
    const changed = hashChunks(markdown.replace("₹1,25,000", "₹1,30,000")).filter((c) => !first.includes(c.contentHash));
    expect(changed).toHaveLength(1);
  });
  it("refuses a short or broken download", () => {
    expect(() => checkDocument("# Hello")).toThrow();
    expect(() => checkDocument("x".repeat(20_000))).toThrow();
    expect(() => checkDocument(markdown)).not.toThrow();
  });
});
