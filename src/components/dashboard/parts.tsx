import type { Sentiment } from "@/lib/db";
import { Icon } from "@/components/chat/icons";
import type { Source } from "@/lib/dashboard/queries";
import { formatCount, SENTIMENT_NAMES } from "@/lib/format";

const FACES = {
  happy: { icon: "happy", color: "#0aac23" },
  neutral: { icon: "neutral", color: "#fbb315" },
  not_happy: { icon: "not_happy", color: "#dc3c3d" },
} as const;
export const MOODS = Object.keys(FACES) as Sentiment[];
export const SOURCE_NAMES = { human: "Human Provided", ai: "AI Evaluated" } as const;

export const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");

export function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-ax-line bg-white p-4 sm:p-5 ${className}`}>
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-6 text-center text-sm text-ax-muted">{children}</p>;

/** The face is an icon as well as a colour, so the mood never depends on colour alone. */
export function Mood({ sentiment, source }: { sentiment: Sentiment | null; source: Source | null }) {
  if (!sentiment || !source) return <span className="text-ax-muted">Not evaluated</span>;
  const face = FACES[sentiment];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span style={{ color: face.color }}><Icon name={face.icon} className="size-5" /></span>
      <span>{SENTIMENT_NAMES[sentiment]}<span className="block text-xs text-ax-muted">{SOURCE_NAMES[source]}</span></span>
    </span>
  );
}

export function MoodSplit({ counts }: { counts: Record<Sentiment, number> }) {
  const total = MOODS.reduce((sum, m) => sum + counts[m], 0);
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-ax-soft">
        {MOODS.map((m) => counts[m] > 0 && (
          <div key={m} title={`${SENTIMENT_NAMES[m]}: ${counts[m]}`} style={{ flexGrow: counts[m], background: FACES[m].color }} />
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {MOODS.map((m) => (
          <li key={m} className="flex items-center gap-2">
            <span style={{ color: FACES[m].color }}><Icon name={FACES[m].icon} className="size-5" /></span>
            <span className="flex-1">{SENTIMENT_NAMES[m]}</span>
            <span className="tabular-nums">{formatCount(counts[m])}</span>
            <span className="w-11 text-right text-ax-muted tabular-nums">{percent(counts[m], total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Bars({ rows }: { rows: { name: string; value: number; text: string; note?: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="mb-1 flex justify-between gap-3">
            <span>{r.name}{r.note && <span className="text-ax-muted"> {r.note}</span>}</span><span className="shrink-0 tabular-nums">{r.text}</span>
          </div>
          <div className="h-2 rounded-r bg-ax-main" style={{ width: max ? `${Math.max((r.value / max) * 100, 0.5)}%` : 0 }} />
        </li>
      ))}
    </ul>
  );
}
