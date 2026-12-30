import "server-only";
import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import type { Sentiment } from "../db";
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

export const createTools = (context: ToolContext) => ({
  search_knowledge_base: tool({
    description: "Search the Alumnx Knowledge Base. Use it for any question about Alumnx.",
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
      return part;
    }),
  };
}
