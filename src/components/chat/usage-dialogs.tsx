import { formatCount, formatInr, formatUsd, STAGE_NAMES } from "@/lib/format";
import type { UsageRow } from "@/lib/usage";
import { Dialog } from "./dialog";

type Totals = { inputTokens: number; outputTokens: number; costUsd: number; estimated: boolean };

const add = (rows: UsageRow[]): Totals => ({
  inputTokens: rows.reduce((sum, r) => sum + r.inputTokens, 0),
  outputTokens: rows.reduce((sum, r) => sum + r.outputTokens, 0),
  costUsd: rows.reduce((sum, r) => sum + r.costUsd, 0),
  estimated: rows.some((r) => r.estimated),
});

export const costOf = (rows: UsageRow[], messageId: string) => add(rows.filter((r) => r.messageId === messageId)).costUsd;

function Line({ label, totals, rate }: { label: string; totals: Totals; rate: number }) {
  return (
    <li className="flex items-baseline gap-3 border-t border-wa-line py-2">
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        <span className="block text-xs text-wa-muted">
          {formatCount(totals.inputTokens)} in, {formatCount(totals.outputTokens)} out{totals.estimated && " (estimated)"}
        </span>
      </span>
      <span className="tabular-nums">{formatInr(totals.costUsd, rate)}</span>
    </li>
  );
}

function Summary({ totals, rate }: { totals: Totals; rate: number }) {
  return (
    <dl className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-wa-field p-3">
      <div><dt className="text-xs text-wa-muted">Cost</dt>
        <dd className="font-semibold">{formatInr(totals.costUsd, rate)}</dd>
        <dd className="text-xs text-wa-muted">{formatUsd(totals.costUsd)}</dd></div>
      <div><dt className="text-xs text-wa-muted">Tokens in</dt><dd className="font-semibold">{formatCount(totals.inputTokens)}</dd></div>
      <div><dt className="text-xs text-wa-muted">Tokens out</dt><dd className="font-semibold">{formatCount(totals.outputTokens)}</dd></div>
    </dl>
  );
}

function Stages({ rows, rate }: { rows: UsageRow[]; rate: number }) {
  const stages = [...new Set(rows.map((r) => r.stage))];
  return (
    <>
      <h3 className="mb-1 text-sm font-semibold">By stage</h3>
      <ul className="text-sm">
        {stages.map((stage) => (
          <Line key={stage} label={STAGE_NAMES[stage]} totals={add(rows.filter((r) => r.stage === stage))} rate={rate} />
        ))}
      </ul>
    </>
  );
}

const NOTE = "The service does not report tokens for searches, so those are estimated from the text length.";

export function MessageInfo({ rows, sources, rate, onClose }: {
  rows: UsageRow[]; sources: string[]; rate: number; onClose: () => void;
}) {
  return (
    <Dialog title="Message info" onClose={onClose}>
      <Summary totals={add(rows)} rate={rate} />
      <Stages rows={rows} rate={rate} />
      {rows.some((r) => r.estimated) && <p className="mb-4 text-xs text-wa-muted">{NOTE}</p>}
      <h3 className="mt-4 mb-1 text-sm font-semibold">Knowledge Base sections used</h3>
      {sources.length === 0 ? <p className="text-sm text-wa-muted">None for this reply.</p> : (
        <ul className="text-sm">
          {sources.map((s) => <li key={s} className="border-t border-wa-line py-2">{s}</li>)}
        </ul>
      )}
    </Dialog>
  );
}

export function ConversationCost({ rows, questions, rate, onClose }: {
  rows: UsageRow[]; questions: { replyId: string; question: string }[]; rate: number; onClose: () => void;
}) {
  return (
    <Dialog title="Conversation cost" onClose={onClose}>
      {rows.length === 0 ? <p className="text-sm text-wa-muted">Nothing has been spent in this chat yet.</p> : (
        <>
          <Summary totals={add(rows)} rate={rate} />
          <Stages rows={rows} rate={rate} />
          <h3 className="mt-4 mb-1 text-sm font-semibold">By question</h3>
          <ul className="text-sm">
            {questions.map((q) => (
              <Line key={q.replyId} label={q.question} totals={add(rows.filter((r) => r.messageId === q.replyId))} rate={rate} />
            ))}
          </ul>
          {rows.some((r) => r.estimated) && <p className="mt-2 text-xs text-wa-muted">{NOTE}</p>}
        </>
      )}
    </Dialog>
  );
}
