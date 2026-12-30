"use client";

import { useState } from "react";
import type { ChatMessage } from "@/lib/ai/tools";
import type { JobCard } from "@/lib/jobs/match";
import type { Sentiment } from "@/lib/db/schema";
import { formatSize, formatTime, SENTIMENT_NAMES } from "@/lib/format";
import { Icon, Ticks } from "./icons";
import { Markdown } from "./markdown";

export const textOf = (message: ChatMessage) =>
  message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n").trim();

export const sourcesOf = (message: ChatMessage) => [
  ...new Set(
    message.parts.flatMap((p) =>
      p.type === "tool-search_knowledge_base" && p.state === "output-available" && "sections" in p.output
        ? p.output.sections.flatMap((s) => s.headingPath.split("\n")[0]!)
        : [],
    ),
  ),
];

export const jobsOf = (message: ChatMessage): JobCard[] =>
  message.parts.flatMap((p) =>
    (p.type === "tool-match_resume" || p.type === "tool-search_jobs") && p.state === "output-available" && "jobs" in p.output
      ? p.output.jobs : [],
  );

const FIT = {
  Strong: "bg-[#d3f5e0] text-[#0b5c35]",
  Good: "bg-[#e0ecfb] text-[#174a8c]",
  Stretch: "bg-[#fdeccb] text-[#7a4a00]",
};
const MODES = { office: "On-site", hybrid: "Hybrid", remote: "Remote" };

function JobItem({ job }: { job: JobCard }) {
  const cities = job.places.flatMap((p) => p.city ?? []);
  const withCity = new Set(job.places.filter((p) => p.city).map((p) => p.country));
  const countries = job.places.filter((p) => !p.city && !withCity.has(p.country)).map((p) => p.country);
  const details = [...new Set([job.company, ...cities.slice(0, 3), ...countries, job.workMode && MODES[job.workMode]])]
    .filter(Boolean).join(", ");
  return (
    <li className="border-t border-wa-line py-3">
      <div className="flex items-start gap-2">
        <a href={job.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 font-semibold break-words text-wa-link hover:underline">
          {job.title}
        </a>
        {job.fit && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${FIT[job.fit]}`}>{job.fit}{job.fit !== "Stretch" && " fit"}</span>}
      </div>
      <p className="text-sm text-wa-muted">{details}</p>
      {(job.why.length > 0 || job.missing.length > 0) && (
        <dl className="mt-1.5 text-sm">
          {job.why.length > 0 && (<><dt className="font-medium">Why it fits</dt>{job.why.map((w) => <dd key={w}>{w}</dd>)}</>)}
          {job.missing.length > 0 && (<><dt className="mt-1 font-medium">What is missing</dt>{job.missing.map((m) => <dd key={m}>{m}</dd>)}</>)}
        </dl>
      )}
      <a href={job.url} target="_blank" rel="noopener noreferrer" aria-label={`View job: ${job.title}`}
        className="mt-1 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-wa-header hover:underline">
        View job <Icon name="open" className="size-4" />
      </a>
    </li>
  );
}

function Bubble({ mine, wide, children }: { mine: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`relative ${wide ? "w-full max-w-[34rem]" : "w-fit max-w-[85%] md:max-w-[65%]"} rounded-lg px-2.5 pt-1.5 pb-1.5 text-[0.94rem] leading-[1.4] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
      mine ? "ml-auto rounded-tr-none bg-wa-mine" : "rounded-tl-none bg-white"}`}>
      <svg viewBox="0 0 8 13" aria-hidden="true"
        className={`absolute top-0 h-[13px] w-2 ${mine ? "-right-2 text-wa-mine" : "-left-2 -scale-x-100 text-white"}`}>
        <path fill="currentColor" d="M0 0h6.5c1.4 0 1.9 1.2 1 2.2L0 11z" />
      </svg>
      {children}
    </div>
  );
}

export function UserMessage({ message }: { message: ChatMessage }) {
  const file = message.parts.find((p) => p.type === "data-resume");
  const extension = file?.data.fileName.split(".").pop()?.toUpperCase();
  return (
    <Bubble mine>
      {file && (
        <div className="mb-1.5 flex items-center gap-3 rounded-md bg-black/5 p-2.5">
          <span className={`grid h-10 w-9 shrink-0 place-items-center rounded text-[0.6rem] font-bold text-white ${extension === "PDF" ? "bg-[#c8372d]" : "bg-[#2b5ea8]"}`}>
            {extension}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium">{file.data.fileName}</span>
            <span className="block text-xs text-wa-muted">{formatSize(file.data.fileSize)}</span>
          </span>
        </div>
      )}
      <span className="break-words whitespace-pre-wrap">{textOf(message)}</span>
      <span className="float-right mt-1.5 ml-3 flex items-center gap-1 text-[0.69rem] text-wa-muted">
        {message.metadata && <time dateTime={message.metadata.createdAt}>{formatTime(message.metadata.createdAt)}</time>}
        <Ticks />
      </span>
    </Bubble>
  );
}

function Feedback({ messageId, initial }: { messageId: string; initial?: Sentiment }) {
  const [value, setValue] = useState(initial);
  const [failed, setFailed] = useState(false);
  async function rate(next: Sentiment) {
    const previous = value;
    setValue(next);
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messageId, value: next }),
    }).catch(() => null);
    setFailed(!response?.ok);
    if (!response?.ok) setValue(previous);
  }
  return (
    <div role="group" aria-label="How was this reply?" className="mt-1 flex flex-wrap items-center gap-1">
      {(["happy", "neutral", "not_happy"] as const).map((option) => (
        <button key={option} onClick={() => rate(option)} aria-pressed={value === option}
          className={`flex h-8 items-center gap-1 rounded-full pr-2.5 pl-1.5 text-xs ${
            value === option ? "bg-wa-header text-white" : "bg-white/80 text-wa-muted hover:bg-white"}`}>
          <Icon name={option} className="size-5" /> {SENTIMENT_NAMES[option]}
        </button>
      ))}
      {failed && <span role="alert" className="text-xs text-red-700">Not saved. Please try again.</span>}
    </div>
  );
}

export function AssistantMessage({ message, cost, done, onInfo }: {
  message: ChatMessage; cost: string | null; done: boolean; onInfo: () => void;
}) {
  const jobs = jobsOf(message);
  return (
    <div>
      <Bubble mine={false} wide={jobs.length > 0}>
        <div className="break-words"><Markdown text={textOf(message)} /></div>
        {jobs.length > 0 && <ul aria-label="Matching jobs" className="mt-2">{jobs.map((job) => <JobItem key={job.id} job={job} />)}</ul>}
        {/* The space is kept while the reply is written, so nothing jumps at the end. */}
        <div className="flex h-5 justify-end">
          {done && message.metadata && (
            <button onClick={onInfo} title="Message info" aria-label="Message info: sources, tokens and cost"
              className="-mr-1 rounded px-1 text-[0.69rem] text-wa-muted underline decoration-dotted underline-offset-2 hover:text-wa-ink">
              {formatTime(message.metadata.createdAt)}{cost && `, ${cost}`}
            </button>
          )}
        </div>
      </Bubble>
      <div className="min-h-9">{done && <Feedback messageId={message.id} initial={message.metadata?.feedback} />}</div>
    </div>
  );
}

export function Typing({ status }: { status: string }) {
  return (
    <Bubble mine={false}>
      <div className="flex min-h-6 items-center gap-2 pr-1 text-wa-muted">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="typing-dot size-2 rounded-full bg-wa-muted" style={{ animationDelay: `${i * 0.2}s` }} />
          ))}
        </span>
        <span className="text-sm">{status}</span>
      </div>
    </Bubble>
  );
}
