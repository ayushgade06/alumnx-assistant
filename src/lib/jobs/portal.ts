import "server-only";
import { createMCPClient } from "@ai-sdk/mcp";
import { env } from "../env";
import { parseJobs, type Job } from "./job";

/** The only portal tools this app can call. Everything else on that server, such as posting a job, is refused. */
const ALLOWED = ["search_jobs_by_keyword", "search_jobs_by_resume"] as const;
type AllowedTool = (typeof ALLOWED)[number];

const TIMEOUT_MS = 15_000;

export const isPortalConnected = () => Boolean(env.ALUMNX_MCP_URL);

/** The link is personal, so it never appears in an error or a log. */
const safeError = (error: unknown) =>
  new Error(
    `Jobs portal: ${error instanceof Error ? error.message : "unknown error"}`
      .replaceAll(env.ALUMNX_MCP_URL ?? "\0", "[link]")
      .replace(/https?:\/\/\S+/g, "[link]"),
  );

async function callOnce(name: AllowedTool, args: Record<string, unknown>): Promise<Job[]> {
  const client = await createMCPClient({
    transport: { type: "http", url: env.ALUMNX_MCP_URL!, redirect: "error" },
    initializationOptions: { timeout: TIMEOUT_MS },
  });
  try {
    const result = await client.callTool({ name, arguments: args, options: { timeout: TIMEOUT_MS } });
    if (result.isError) throw new Error("the search returned an error");
    const content = Array.isArray(result.content) ? result.content : [];
    return parseJobs(content.map((part) => (part.type === "text" ? part.text : "")).join("\n"));
  } finally {
    await client.close().catch(() => {});
  }
}

/** Exported only so a test can prove that other tool names are refused. Use the two searches below. */
export async function callPortal(name: string, args: Record<string, unknown>): Promise<Job[]> {
  if (!(ALLOWED as readonly string[]).includes(name)) throw new Error(`The tool ${name} is not allowed.`);
  if (!isPortalConnected()) throw new Error("The jobs portal is not connected.");
  const tool = name as AllowedTool;
  try {
    return await callOnce(tool, args).catch(() => callOnce(tool, args));
  } catch (error) {
    throw safeError(error);
  }
}

/** The portal looks for the exact word or phrase in the title and description. */
export const searchByKeyword = (keyword: string, limit = 40) =>
  callPortal("search_jobs_by_keyword", { keyword, topN: limit });

export const searchByResume = (resumeText: string, limit = 40) =>
  callPortal("search_jobs_by_resume", { resumeText, topN: limit });
