import "server-only";
import { createMCPClient } from "@ai-sdk/mcp";
import { env } from "../env";
import { parseJobs, type Job } from "./job";

/** The only portal tools this app can call. Everything else on that server, such as posting a job, is refused. */
const ALLOWED = ["search_jobs_by_keyword", "search_jobs_by_resume"] as const;
type AllowedTool = (typeof ALLOWED)[number];

const TIMEOUT_MS = 15_000;
const RETRY_AFTER_MS = 1000;

export const isPortalConnected = () => Boolean(env.ALUMNX_MCP_URL);

/** The link is personal, so it never appears in an error or a log. */
const safeError = (error: unknown) =>
  new Error(
    `Jobs portal: ${error instanceof Error ? error.message : "unknown error"}`
      .replaceAll(env.ALUMNX_MCP_URL ?? "\0", "[link]")
      .replace(/https?:\/\/\S+/g, "[link]")
      .slice(0, 200),
  );

const connect = () =>
  createMCPClient({
    transport: { type: "http", url: env.ALUMNX_MCP_URL!, redirect: "error" },
    protocolVersionDiscovery: false, // the portal uses the older handshake, so this saves a request
    initializationOptions: { timeout: TIMEOUT_MS },
  });

// The portal answers 503 when several connections open at once, so searches take turns on one connection.
// ponytail: one line of waiting per server instance. A search takes about 40 ms, so split it only if that grows.
let connection: ReturnType<typeof connect> | null = null;
let turn: Promise<unknown> = Promise.resolve();
let waiting = 0;

async function disconnect() {
  const open = connection;
  connection = null;
  await open?.then((client) => client.close()).catch(() => {});
}

async function callOnce(name: AllowedTool, args: Record<string, unknown>): Promise<Job[]> {
  const client = await (connection ??= connect());
  const result = await client.callTool({ name, arguments: args, options: { timeout: TIMEOUT_MS } });
  if (result.isError) throw new Error("the search returned an error");
  const content = Array.isArray(result.content) ? result.content : [];
  return parseJobs(content.map((part) => (part.type === "text" ? part.text : "")).join("\n"));
}

async function callWithRetry(name: AllowedTool, args: Record<string, unknown>): Promise<Job[]> {
  try {
    return await callOnce(name, args);
  } catch {
    await disconnect();
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    return callOnce(name, args);
  }
}

/** Exported only so a test can prove that other tool names are refused. Use the two searches below. */
export async function callPortal(name: string, args: Record<string, unknown>): Promise<Job[]> {
  if (!(ALLOWED as readonly string[]).includes(name)) throw new Error(`The tool ${name} is not allowed.`);
  if (!isPortalConnected()) throw new Error("The jobs portal is not connected.");
  waiting++;
  const search = turn.then(() => callWithRetry(name as AllowedTool, args));
  turn = search.catch(() => {});
  try {
    return await search;
  } catch (error) {
    throw safeError(error);
  } finally {
    if (--waiting === 0) await disconnect();
  }
}

/** The portal looks for the exact word or phrase in the title and description. */
export const searchByKeyword = (keyword: string, limit = 40) =>
  callPortal("search_jobs_by_keyword", { keyword, topN: limit });

export const searchByResume = (resumeText: string, limit = 40) =>
  callPortal("search_jobs_by_resume", { resumeText, topN: limit });
