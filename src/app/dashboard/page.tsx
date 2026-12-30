import Link from "next/link";
import { logOut } from "@/app/dashboard/actions";
import { DayChart } from "@/components/dashboard/day-chart";
import { RefreshButton } from "@/components/dashboard/forms";
import { Bars, Card, Empty, Mood, MOODS, MoodSplit, percent, SOURCE_NAMES } from "@/components/dashboard/parts";
import { isLoggedIn } from "@/lib/dashboard/auth";
import { dashboardData, PAGE_SIZE, RANGES, type Range } from "@/lib/dashboard/queries";
import type { Sentiment } from "@/lib/db";
import { env } from "@/lib/env";
import { formatCount, formatDay, formatInr, formatTime, formatUsd, QUESTION_TYPE_NAMES, STAGE_NAMES } from "@/lib/format";
import { maskContacts } from "@/lib/resume/redact";

/** The estimates sent to Alumnx before building, in dollars for one question. */
const ESTIMATES = [
  { kind: "kb", name: "Knowledge Base question", usd: 0.00173 },
  { kind: "search", name: "Job search", usd: 0.0024425 },
  { kind: "resume", name: "Resume matched to jobs", usd: 0.0035775 },
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string; page?: string }> }) {
  const canRefresh = await isLoggedIn();
  const params = await searchParams;
  const range: Range = params.range && Object.hasOwn(RANGES, params.range) ? (params.range as Range) : "7";
  const page = Math.min(Math.max(Math.trunc(Number(params.page)) || 1, 1), 10_000);
  const data = await dashboardData(range, page);
  const { totals } = data;
  const inr = (usd: number) => formatInr(usd, env.USD_TO_INR);
  const when = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

  const counts = (from: typeof data.moods) =>
    Object.fromEntries(MOODS.map((m) => [m, from.filter((r) => r.sentiment === m).reduce((sum, r) => sum + r.count, 0)])) as Record<Sentiment, number>;
  const replies = data.moods.reduce((sum, r) => sum + r.count, 0);
  const notEvaluated = data.moods.filter((r) => !r.source).reduce((sum, r) => sum + r.count, 0);
  const types = data.types.flatMap((t) => (t.type ? [{ ...t, type: t.type }] : []));
  const typed = types.reduce((sum, r) => sum + r.count, 0);
  const dayName = (day: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day));
  const link = (r: Range, p = 1) => `/dashboard?range=${r}${p > 1 ? `&page=${p}` : ""}`;
  const totalChats = data.chats[0]?.total ?? 0;

  return (
    <>
      <header className="bg-ax-deep text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 sm:px-6">
          <h1 className="flex-1 text-xl font-semibold">Agent Analytics</h1>
          <Link href="/" className="flex min-h-9 items-center text-sm hover:underline">Open the chat</Link>
          {canRefresh && <form action={logOut}><button className="min-h-9 text-sm hover:underline">Log out</button></form>}
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6">
        <nav aria-label="Date range" className="flex gap-1">
          {(Object.keys(RANGES) as Range[]).sort((a, b) => (a === "all" ? 1 : b === "all" ? -1 : Number(a) - Number(b))).map((r) => (
            <Link key={r} href={link(r)} aria-current={r === range ? "page" : undefined}
              className={`flex min-h-10 items-center rounded-lg px-4 text-sm font-medium ${r === range ? "bg-ax-main text-white" : "hover:bg-ax-soft"}`}>
              {RANGES[r]}
            </Link>
          ))}
        </nav>

        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            ["Conversations", formatCount(totals.conversations), ""],
            ["Questions", formatCount(totals.questions), ""],
            ["Tokens", formatCount(totals.input + totals.output), `${formatCount(totals.input)} in, ${formatCount(totals.output)} out`],
            ["Cost", inr(totals.cost), formatUsd(totals.cost)],
          ].map(([name, value, note]) => (
            <div key={name} className="rounded-xl border border-ax-line bg-white p-4">
              <dt className="text-sm text-ax-muted">{name}</dt>
              <dd className="mt-1 text-2xl font-semibold">{value}<span className="block min-h-5 text-xs font-normal text-ax-muted">{note}</span></dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Question types">
            {typed ? (
              <Bars rows={types.map((t) => ({
                name: QUESTION_TYPE_NAMES[t.type], value: t.count, text: formatCount(t.count), note: percent(t.count, typed),
              }))} />
            ) : <Empty>No evaluated questions in this period.</Empty>}
            {notEvaluated > 0 && <p className="mt-3 text-sm text-ax-muted">Not evaluated: {formatCount(notEvaluated)} of {formatCount(replies)} replies</p>}
          </Card>
          <Card title="Sentiment">
            {replies - notEvaluated ? <MoodSplit counts={counts(data.moods)} /> : <Empty>No sentiment in this period.</Empty>}
            {notEvaluated > 0 && <p className="mt-3 text-sm text-ax-muted">Not evaluated: {formatCount(notEvaluated)} of {formatCount(replies)} replies</p>}
          </Card>
        </div>

        <Card title="Feedback source">
          <div className="grid gap-6 sm:grid-cols-2">
            {(["human", "ai"] as const).map((source) => {
              const rows = data.moods.filter((r) => r.source === source);
              const total = rows.reduce((sum, r) => sum + r.count, 0);
              return (
                <div key={source}>
                  <h3 className="mb-3 text-sm font-medium">{SOURCE_NAMES[source]}
                    <span className="font-normal text-ax-muted"> {formatCount(total)} {total === 1 ? "reply" : "replies"}, {percent(total, replies - notEvaluated)}</span>
                  </h3>
                  {total ? <MoodSplit counts={counts(rows)} /> : <Empty>{source === "human" ? "Nobody has tapped a face yet." : "Nothing evaluated yet."}</Empty>}
                </div>
              );
            })}
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Tokens by day">
            {data.days.length ? <DayChart unit="Tokens" rows={data.days.map((d) => ({ day: dayName(d.day), value: d.tokens, text: formatCount(d.tokens) }))} /> : <Empty>No tokens used in this period.</Empty>}
          </Card>
          <Card title="Cost by day">
            {data.days.length ? <DayChart money unit="Cost" rows={data.days.map((d) => ({ day: dayName(d.day), value: d.cost * env.USD_TO_INR, text: inr(d.cost) }))} /> : <Empty>No cost in this period.</Empty>}
          </Card>
          <Card title="Cost by step">
            {data.stages.length ? (
              <Bars rows={data.stages.map((s) => ({ name: STAGE_NAMES[s.stage], value: s.cost, text: inr(s.cost), note: `${formatCount(s.calls)} calls` }))} />
            ) : <Empty>No cost in this period.</Empty>}
          </Card>
          <Card title="Average cost of one question">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-ax-muted">
                <th className="pb-2 font-medium">Kind</th><th className="pb-2 text-right font-medium">Estimate</th><th className="pb-2 text-right font-medium">Measured</th>
              </tr></thead>
              <tbody>
                {ESTIMATES.map((e) => {
                  const real = data.kinds.find((k) => k.kind === e.kind);
                  return (
                    <tr key={e.kind} className="border-t border-ax-line">
                      <td className="py-2.5 pr-2">{e.name}<span className="block text-xs text-ax-muted">{formatCount(real?.replies ?? 0)} answered</span></td>
                      <td className="py-2.5 text-right tabular-nums">{inr(e.usd)}</td>
                      <td className="py-2.5 text-right font-medium tabular-nums">{real ? inr(real.cost) : "None yet"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </div>

        <Card title="Questions we could not answer">
          {data.unanswered.length ? (
            <ul className="text-sm">
              {data.unanswered.map((q, i) => (
                <li key={i} className="border-t border-ax-line first:border-0">
                  <Link href={`/dashboard/c/${q.conversation_id}`} className="flex flex-wrap justify-between gap-x-4 py-2.5 hover:bg-ax-page">
                    <span className="min-w-0 break-words">{maskContacts(q.question ?? "").slice(0, 200)}</span><span className="text-ax-muted">{when(q.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>Every question in this period was answered.</Empty>}
        </Card>

        <Card title="Conversations">
          {data.chats.length ? (
            <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5" tabIndex={0} role="region" aria-label="Conversations table">
              <table className="w-full min-w-[44rem] text-sm">
                <thead><tr className="text-left text-ax-muted">
                  {["First question", "Questions", "Sentiment", "Tokens in", "Tokens out", "Cost"].map((h, i) => (
                    <th key={h} className={`pb-2 pl-3 font-medium first:pl-0 ${i === 1 || i > 2 ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr></thead>
                <tbody className="tabular-nums">
                  {data.chats.map((c) => (
                    <tr key={c.id} className="border-t border-ax-line align-top">
                      <td className="max-w-xs py-2.5"><Link href={`/dashboard/c/${c.id}`} className="font-medium break-words text-ax-main hover:underline">{maskContacts(c.title)}</Link>
                        <span className="block text-xs text-ax-muted">{when(c.updated_at)}</span></td>
                      <td className="py-2.5 pl-3 text-right">{c.questions}</td>
                      <td className="py-2.5 pl-3"><Mood sentiment={c.sentiment} source={c.source} /></td>
                      <td className="py-2.5 pl-3 text-right">{formatCount(c.input)}</td>
                      <td className="py-2.5 pl-3 text-right">{formatCount(c.output)}</td>
                      <td className="py-2.5 pl-3 text-right">{inr(c.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>No conversations {page > 1 ? "on this page" : "in this period"}.</Empty>}
          <div className="mt-3 flex items-center justify-between gap-3 text-sm">
            <p className="text-ax-muted">Sentiment is the latest feedback from the user, or the latest AI evaluation if there is none.</p>
            <p className="flex shrink-0 gap-4">
              {page > 1 && <Link href={link(range, page - 1)} className="text-ax-main hover:underline">Newer</Link>}
              {page * PAGE_SIZE < totalChats && <Link href={link(range, page + 1)} className="text-ax-main hover:underline">Older</Link>}
            </p>
          </div>
        </Card>

        <Card title="Knowledge Base">
          <p className="text-sm text-ax-muted">
            {data.kb.synced ? `${formatCount(data.kb.chunks)} sections, last refreshed ${when(data.kb.synced)}` : "Not loaded yet"}
          </p>
          {canRefresh ? <div className="mt-4"><RefreshButton /></div> : (
            <Link href="/dashboard/login" className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-ax-main hover:underline">Team login to refresh</Link>
          )}
        </Card>
      </main>
    </>
  );
}
