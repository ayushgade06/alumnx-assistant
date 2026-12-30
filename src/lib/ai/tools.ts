import "server-only";
import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import type { Sentiment } from "../db";
import { matchResume, searchJobs, type JobResult } from "../jobs/match";
import type { Chunk } from "../kb/chunk";
import { searchKnowledgeBase } from "../kb/search";
import type { CallContext } from "../pricing";

export type ToolContext = CallContext & {
  visitorId: string;
  /** Tells the user what is happening while they wait. */
  status: (text: string) => void;
};

/** An old result, shortened before it goes back to the model. */
type Shortened = { summary: string };
const isShortened = (output: object): output is Shortened => "summary" in output;

const text = (value: string) => ({ type: "text" as const, value });

const jobText = (output: JobResult | Shortened) => {
  if (isShortened(output)) return text(output.summary);
  if ("problem" in output) return text(output.problem);
  if (output.jobs.length === 0) return text("No suitable jobs found. Say so and suggest another role, skill or place.");
  const jobs = output.jobs.map(({ title, company, places, workMode, fit, why, missing }) => ({
    title, company, places, workMode, fit, why, missing,
  }));
  return text(`The user already sees these as cards with links, right below your reply, best first. Reply with one or two sentences about them and call them "the jobs below". Do not list them again. Every card has a "View job" link, so never write a job link yourself. ${output.note ? `Tell the user: ${output.note} ` : ""}\n${JSON.stringify(jobs)}`);
};

export const createTools = (context: ToolContext) => ({
  search_knowledge_base: tool({
    description: "Search the Alumnx Knowledge Base. Use it for any question about Alumnx: programs, fees, dates, people, policies, and contact details such as phone, email and office. \"You\" in a question means Alumnx, so \"How do I contact you?\" needs this tool.",
    inputSchema: z.object({
      query: z.string().min(1).max(500).describe("A full, standalone question in English, using the earlier messages."),
    }),
    execute: async ({ query }): Promise<{ sections: Chunk[] } | Shortened> => {
      context.status("Looking in the Knowledge Base");
      try {
        return { sections: await searchKnowledgeBase(query, context) };
      } catch (error) {
        console.error("Knowledge Base search failed", error instanceof Error ? error.name : "");
        throw new Error("The Knowledge Base search is not working right now. Say so and ask the user to try again.");
      }
    },
    toModelOutput: ({ output }) => {
      if (isShortened(output)) return text(output.summary);
      if (output.sections.length === 0) return text("Nothing found.");
      return text(
        "These are the closest sections. They may not contain the answer. If they do not, say so.\n\n" +
          output.sections.map((s) => s.content).join("\n\n---\n\n"),
      );
    },
  }),
  match_resume: tool({
    description: "Match the resume the user has just uploaded to jobs on the portal. To narrow earlier results, use search_jobs instead.",
    inputSchema: z.object({}),
    execute: (): Promise<JobResult | Shortened> => matchResume(context),
    toModelOutput: ({ output }) => jobText(output),
  }),
  search_jobs: tool({
    description: "Search the jobs portal by role or skill. It also uses the saved resume profile, if there is one.",
    inputSchema: z.object({
      keywords: z.string().min(1).max(200).describe("A role or skill, such as \"data scientist\" or \"React\". Separate several with commas. For a follow-up, use the role from earlier."),
      location: z.string().max(100).optional().describe("A city or country, or \"remote\". Leave out if the user did not ask for one."),
      experience: z.number().min(0).max(60).optional().describe("Years of experience, only if the user gave them."),
    }),
    execute: (input): Promise<JobResult | Shortened> => searchJobs(input, context),
    toModelOutput: ({ output }) => jobText(output),
  }),
});

export type Tools = ReturnType<typeof createTools>;
export type ChatMessage = UIMessage<
  { createdAt: string; feedback?: Sentiment },
  { status: { text: string }; resume: { resumeId: string; fileName: string; fileSize: number } },
  InferUITools<Tools>
>;

/** Old tool results are replaced by a short summary, so a long chat stays cheap. */
export function shortenOldResults(message: ChatMessage): ChatMessage {
  return {
    ...message,
    parts: message.parts.map((part) => {
      if (part.type === "tool-search_knowledge_base" && part.state === "output-available" && !isShortened(part.output)) {
        const headings = part.output.sections.map((s) => s.headingPath.split("\n")[0]).join("; ");
        return { ...part, output: { summary: headings ? `Sections found earlier: ${headings}` : "Nothing found." } };
      }
      if (
        (part.type === "tool-match_resume" || part.type === "tool-search_jobs") &&
        part.state === "output-available" && "jobs" in part.output
      ) {
        // No links here: a model that sees job links also writes invented ones. The cards show the real links.
        const jobs = part.output.jobs.map((j, i) => `${i + 1}. ${j.title}${j.company ? ` at ${j.company}` : ""} (${j.skills.join(", ")})`);
        return { ...part, output: { summary: `Jobs shown earlier:\n${jobs.join("\n") || "none"}` } } as typeof part;
      }
      return part;
    }),
  };
}
