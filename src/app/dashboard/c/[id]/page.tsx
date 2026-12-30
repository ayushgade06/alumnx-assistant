import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { Markdown } from "@/components/chat/markdown";
import { jobsOf } from "@/lib/jobs/job";
import { Mood } from "@/components/dashboard/parts";
import { loadMessages } from "@/lib/chats";
import { chatInsights } from "@/lib/dashboard/queries";
import { env } from "@/lib/env";
import { formatCount, formatDay, formatInr, formatTime, QUESTION_TYPE_NAMES } from "@/lib/format";
import { maskContacts } from "@/lib/resume/redact";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [messages, insights] = await Promise.all([loadMessages(id.data), chatInsights(id.data)]);
  if (messages.length === 0) notFound();
  const byMessage = new Map(insights.map((i) => [i.message_id, i]));

  return (
    <main className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
      <Link href="/dashboard" className="inline-flex min-h-10 items-center text-sm font-medium text-ax-main hover:underline">Back to the dashboard</Link>
      <h1 className="mt-1 text-xl font-semibold">Conversation</h1>
      <p className="mb-5 text-sm text-ax-muted">Emails and phone numbers are hidden.</p>
      <ol className="space-y-4">
        {messages.map((message) => {
          const insight = byMessage.get(message.id);
          const jobs = jobsOf(message);
          const time = message.metadata!.createdAt!;
          const text = message.parts.map((p) => (p.type === "text" ? p.text : p.type === "data-resume" ? "[Uploaded a resume]" : "")).filter(Boolean).join("\n\n");
          return (
            <li key={message.id} className={`rounded-xl border border-ax-line p-4 ${message.role === "user" ? "bg-ax-soft" : "bg-white"}`}>
              <p className="mb-1.5 flex justify-between gap-3 text-sm"><span className="font-semibold">{message.role === "user" ? "User" : "Assistant"}</span>
                <span className="text-ax-muted">{formatDay(time)}, {formatTime(time)}</span></p>
              <div className="break-words"><Markdown text={maskContacts(text)} /></div>
              {jobs.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {jobs.map((j) => <li key={j.id}><a href={j.url} target="_blank" rel="noopener noreferrer" className="text-ax-main hover:underline">{j.title}</a>{j.company && `, ${j.company}`}</li>)}
                </ul>
              )}
              {insight && (
                <div className="mt-3 flex flex-wrap items-start gap-x-6 gap-y-2 border-t border-ax-line pt-3 text-sm">
                  <Mood sentiment={insight.sentiment} source={insight.source} />
                  {insight.type && <span>{QUESTION_TYPE_NAMES[insight.type]}{insight.source === "ai" && <span className="block text-xs text-ax-muted">{maskContacts(insight.reason ?? "")}</span>}</span>}
                  <span className="tabular-nums sm:ml-auto sm:text-right">{formatInr(insight.cost, env.USD_TO_INR)}
                    <span className="block text-xs text-ax-muted">{formatCount(insight.input)} tokens in, {formatCount(insight.output)} out</span></span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
