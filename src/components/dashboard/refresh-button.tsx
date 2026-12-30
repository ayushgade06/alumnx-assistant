"use client";
import { useActionState } from "react";
import { refreshKnowledgeBase } from "@/app/dashboard/actions";

const button = "min-h-11 rounded-lg bg-ax-main px-4 font-medium text-white hover:bg-ax-deep disabled:opacity-60";

export function RefreshButton() {
  const [result, action, busy] = useActionState(refreshKnowledgeBase, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button disabled={busy} className={button}>{busy ? "Refreshing…" : "Refresh Knowledge Base"}</button>
      <p role="status" className="text-sm text-ax-muted">{result}</p>
    </form>
  );
}
