import type { ChatMessage } from "../ai/tools";
import type { JobCard } from "./match";

export type Place = { city: string | null; country: string | null };

export type Job = {
  /** The code at the end of the portal link. */
  id: string;
  title: string;
  /** Null when the portal's answer did not include it. */
  company: string | null;
  skills: string[];
  minYears: number;
  /** Null means the portal gives no upper limit. */
  maxYears: number | null;
  places: Place[];
  workMode: "office" | "hybrid" | "remote" | null;
  url: string;
};

function parseUrl(text: string | undefined): Pick<Job, "id" | "url"> | null {
  if (!text) return null;
  const url = /^[\w-]+$/.test(text) ? `https://alumnx.com/jobs/${text}` : text;
  if (!URL.canParse(url)) return null;
  const { protocol, pathname } = new URL(url);
  const id = pathname.split("/").filter(Boolean).at(-1);
  return protocol === "https:" && id ? { id, url } : null;
}

/**
 * "Fresher" is what the portal shows when both limits are 0, which often means "not specified".
 * So it gives no upper limit. The same goes for a maximum below the minimum.
 */
export function parseExperience(text = ""): Pick<Job, "minYears" | "maxYears"> {
  const [min = 0, max = 0] = (text.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  return { minYears: min, maxYears: max > 0 && max >= min ? max : null };
}

function parsePlace(text: string): Place[] {
  if (!text || /^(not specified|global|anywhere)$/i.test(text)) return [];
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  const country = parts.pop() ?? null;
  return [{ city: parts.join(", ") || null, country }];
}

/**
 * The portal answers with a numbered text list, and the two searches show different fields:
 * by keyword gives the work mode, by resume gives the company and skills. Missing fields are fine.
 */
export function parseJobs(text: string): Job[] {
  return text.split(/\n(?=\d+\. \*\*)/).flatMap((entry) => {
    const title = /^\d+\. \*\*(.+?)\*\*(?: at (.+))?$/m.exec(entry);
    const link = parseUrl(/^\s*Apply:\s*(\S+)/m.exec(entry)?.[1]);
    if (!title || !link) return [];

    // Fields and places are both separated by " | ", so a piece without a label belongs to the field before it.
    const fields: Record<string, string[]> = {};
    let current: string[] = [];
    for (const piece of entry.split("\n").slice(1).filter((l) => !/^\s*Apply:/.test(l)).join(" | ").split(" | ")) {
      const label = /^\s*(Mode|Location|Experience|Skills): ?(.*)$/.exec(piece);
      if (label) current = fields[label[1]!] = [label[2]!.trim()];
      else if (piece.trim()) current.push(piece.trim());
    }
    const mode = fields.Mode?.[0]?.toLowerCase();
    return [{
      ...link,
      title: title[1]!.trim(),
      company: title[2]?.trim() || null,
      skills: fields.Skills?.join(", ").split(",").map((s) => s.trim()).filter(Boolean) ?? [],
      ...parseExperience(fields.Experience?.[0]),
      places: fields.Location?.flatMap(parsePlace) ?? [],
      workMode: mode === "office" || mode === "hybrid" || mode === "remote" ? mode : null,
    }];
  });
}

/** The job cards in a reply. */
export const jobsOf = (message: ChatMessage): JobCard[] =>
  message.parts.flatMap((p) =>
    (p.type === "tool-match_resume" || p.type === "tool-search_jobs") && p.state === "output-available" && "jobs" in p.output
      ? p.output.jobs : [],
  );
