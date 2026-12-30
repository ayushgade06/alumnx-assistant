"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = { day: string; value: number; text: string };

/** One measure by day. Tokens and cost each get their own chart, because their scales differ. */
export function DayChart({ rows, unit, money }: { rows: Row[]; unit: string; money?: boolean }) {
  const tick = { fill: "#655d7a", fontSize: 12 };
  return (
    <>
      <div className="h-52" role="img" aria-label={`${unit} by day. The same numbers are in the table below.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#e6e1f0" />
            <XAxis dataKey="day" tick={tick} tickLine={false} axisLine={{ stroke: "#e6e1f0" }} minTickGap={16} />
            <YAxis tick={tick} tickLine={false} axisLine={false} width={48}
              tickFormatter={(v: number) => (money ? `₹${v}` : new Intl.NumberFormat("en", { notation: "compact" }).format(v))} />
            <Tooltip cursor={{ fill: "#ece6fa" }} isAnimationActive={false}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
                return row ? (
                  <div className="rounded-lg border border-ax-line bg-white px-3 py-2 text-sm shadow-sm">
                    <p className="font-semibold">{row.text}</p><p className="text-ax-muted">{row.day}</p>
                  </div>
                ) : null;
              }} />
            <Bar dataKey="value" fill="#5b2bbf" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-ax-muted">Show as a table</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead><tr className="text-left text-ax-muted"><th className="py-1 font-medium">Day</th><th className="py-1 text-right font-medium">{unit}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.day} className="border-t border-ax-line"><td className="py-1">{r.day}</td><td className="py-1 text-right">{r.text}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}
