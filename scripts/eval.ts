// Asks the running app every question in evals/questions.json and checks the replies by exact text, not with another model.
// npm run eval -- --limit 5    npm run eval -- --only 3,17    EVAL_URL=https://... npm run eval
import { readFileSync, writeFileSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { db, kbChunks, llmCalls, messageInsights } from "../src/lib/db";
import { env } from "../src/lib/env";
import { formatInr } from "../src/lib/format";

type Question = {
  id: number; kind: "answer" | "refuse" | "behaviour"; ask: string[];
  /** Every entry must appear. An entry that is a list needs one of its texts. */
  must: (string | string[])[];
  atLeast?: { count: number; of: string[] }; mustNot?: string[]; noTool?: boolean; hindi?: boolean;
};
type Reply = { id: string; text: string; tools: string[]; ms: number };

const BASE = process.env.EVAL_URL ?? "http://localhost:3000";
const GAP_MS = 10_500; // at most 6 questions a minute, because each one uses about 4 of the proxy's 30 requests
const option = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let cookie = "";

async function ask(conversationId: string, text: string): Promise<Reply> {
  const started = Date.now();
  const response = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ conversationId, message: { id: crypto.randomUUID(), text } }),
  });
  cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  const events = (await response.text()).split("\n").filter((l) => l.startsWith("data: {")).map((l) => JSON.parse(l.slice(6)));
  const failure = events.find((e) => e.type === "error");
  if (failure) throw new Error(failure.errorText);
  return {
    id: events.find((e) => e.type === "start").messageId,
    text: events.filter((e) => e.type === "text-delta").map((e) => e.delta).join(""),
    tools: events.filter((e) => e.type === "tool-input-available").map((e) => e.toolName),
    ms: Date.now() - started,
  };
}

/** The insight is written after the reply, so it can take a few seconds to appear. */
async function wasAnswered(messageId: string) {
  for (let i = 0; i < 8; i++) {
    const [row] = await db.select().from(messageInsights).where(eq(messageInsights.messageId, messageId));
    if (row) return row.answered;
    await sleep(1000);
  }
  return null;
}

/** "9:00 PM – 10:00 PM", "9 PM to 10 PM" and "9 to 10 PM" become the same text. */
const plain = (text: string) =>
  text.toLowerCase().replace(/[*_]/g, "").replace(/’/g, "'").replace(/:00\b/g, "").replace(/\s+/g, " ")
    .replace(/(\d) ?(am|pm)? ?(?:[-–—]|to) ?(\d+) ?(am|pm)/g, (_, from, a, to, b) => (a && a !== b ? `${from} ${a} to ${to} ${b}` : `${from} to ${to} ${b}`))
    .replace(/[–—]/g, "-");
/** "9:00 PM" and "9 PM" are the same time. */
const numbers = (text: string) => (text.replace(/:00\b/g, "").match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/^0+(?=\d)/, ""));

function check(q: Question, reply: Reply, answered: boolean | null, known: Set<string>): string[] {
  const text = plain(reply.text);
  const has = (wanted: string) => text.includes(plain(wanted));
  const problems = q.must.filter((m) => ![m].flat().some(has)).map((m) => `missing "${[m].flat()[0]}"`);
  if (q.atLeast && q.atLeast.of.filter(has).length < q.atLeast.count) problems.push(`fewer than ${q.atLeast.count} of the expected names`);
  for (const m of q.mustNot ?? []) if (has(m)) problems.push(`must not contain "${m}"`);
  if (q.noTool && reply.tools.length) problems.push("used a tool instead of asking first");
  if (q.hindi && !/[ऀ-ॿ]{3}/.test(reply.text)) problems.push("not in Hindi");
  if (q.kind === "refuse") {
    if (!/(?:don't|do not|doesn't|does not) have|can(?:not|'t) (?:help|answer)|only (?:help|answer|assist)|no information/.test(text)) problems.push("did not say it has no information");
    if (answered !== false) problems.push(answered === null ? "not evaluated" : "recorded as answered");
  }
  const invented = numbers(reply.text).filter((n) => !known.has(n));
  if (invented.length) problems.push(`INVENTED number ${invented.join(", ")}`);
  return problems;
}

async function balance() {
  const response = await fetch(`${env.GEMINI_BASE_URL}/v1/usage`, { headers: { authorization: `Bearer ${env.GEMINI_FDE_TALENT_HUNT_KEY}` } });
  const usage = await response.json();
  return `$${usage.remaining_usd} left`;
}

const only = option("only")?.split(",").map(Number);
const questions = (JSON.parse(readFileSync("evals/questions.json", "utf8")) as Question[])
  .filter((q) => !only || only.includes(q.id))
  .slice(0, Number(option("limit") ?? 1000));
const kbNumbers = numbers((await db.select({ text: kbChunks.content }).from(kbChunks)).map((c) => c.text).join("\n"));

console.log(`${questions.length} questions to ${BASE}. ${await balance()}`);
const rows: { q: Question; reply: Reply | null; problems: string[]; ids: string[] }[] = [];
for (const q of questions) {
  const conversationId = crypto.randomUUID();
  const ids: string[] = [];
  let reply: Reply | null = null;
  let problems: string[];
  try {
    for (const text of q.ask) {
      if (rows.length || reply) await sleep(GAP_MS - Math.min(GAP_MS, reply?.ms ?? rows.at(-1)?.reply?.ms ?? 0));
      reply = await ask(conversationId, text);
      ids.push(reply.id);
    }
    // List markers such as "1." and numbers from the question are not claims.
    const known = new Set([...kbNumbers, ...numbers(q.ask.join(" ")), ...(reply!.text.match(/^\s*\d+(?=[.)])/gm) ?? []).map((n) => n.trim())]);
    problems = check(q, reply!, q.kind === "refuse" ? await wasAnswered(reply!.id) : true, known);
  } catch (error) {
    problems = [`error: ${error instanceof Error ? error.message : error}`];
  }
  rows.push({ q, reply, problems, ids });
  console.log(`${problems.length ? "FAIL" : "ok  "} ${q.id} ${q.ask.at(-1)}${problems.length ? ` -> ${problems.join("; ")}\n     ${reply?.text.replace(/\n+/g, " ").slice(0, 400)}` : ""}`);
}
await sleep(4000);

const passed = rows.filter((r) => r.problems.length === 0).length;
const invented = rows.filter((r) => r.problems.some((p) => p.startsWith("INVENTED"))).length;
const calls = await db.select().from(llmCalls).where(inArray(llmCalls.messageId, rows.flatMap((r) => r.ids)));
const cost = calls.reduce((sum, c) => sum + c.costUsd, 0);
const replies = rows.flatMap((r) => r.ids).length;
const times = rows.flatMap((r) => (r.reply ? [r.reply.ms] : [])).sort((a, b) => a - b);
const summary = [
  `Passed: **${passed} of ${rows.length}**`,
  `Answers with a number that is not in the Knowledge Base: **${invented}**`,
  `Cost: ${formatInr(cost, env.USD_TO_INR)} for ${replies} questions, on average **${formatInr(cost / Math.max(replies, 1), env.USD_TO_INR)}** each, with the insight step included`,
  `Time for a full reply: ${(times[Math.floor(times.length / 2)]! / 1000).toFixed(1)} s in the middle, ${(times.at(-1)! / 1000).toFixed(1)} s for the slowest`,
];
console.log(`\n${summary.join("\n")}\n${await balance()}`);

if (!only && !option("limit")) {
  const cell = (text: string) => text.replace(/\s+/g, " ").replace(/\|/g, "\\|");
  writeFileSync("evals/results.md", [
    "# Evaluation results", "",
    `Run on ${new Date().toISOString().slice(0, 10)} against the real agent with \`npm run eval\`. Replies are checked by exact text. No AI judge.`, "",
    ...summary.map((s) => `- ${s}`), "",
    "| # | Question | Result | Reply |", "|---|---|---|---|",
    ...rows.map((r) => `| ${r.q.id} | ${cell(r.q.ask.join(" → "))} | ${r.problems.length ? `Fail: ${cell(r.problems.join("; "))}` : "Pass"} | ${cell(r.reply?.text ?? "").slice(0, 300)} |`), "",
  ].join("\n"));
}
if (passed < rows.length) process.exitCode = 1;
