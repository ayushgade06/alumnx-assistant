"use client";
import { useActionState } from "react";
import { logIn, refreshKnowledgeBase } from "@/app/dashboard/actions";

const button = "min-h-11 rounded-lg bg-ax-main px-4 font-medium text-white hover:bg-ax-deep disabled:opacity-60";

export function LoginForm() {
  const [error, action, busy] = useActionState(logIn, null);
  const field = "mt-1 block w-full rounded-lg border border-ax-line bg-white px-3 py-2.5";
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-medium">Username
        <input name="user" required autoComplete="username" autoCapitalize="none" className={field} />
      </label>
      <label className="block text-sm font-medium">Password
        <input name="password" type="password" required autoComplete="current-password" className={field} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className={`${button} w-full`}>{busy ? "Logging in…" : "Log in"}</button>
    </form>
  );
}

export function RefreshButton() {
  const [result, action, busy] = useActionState(refreshKnowledgeBase, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button disabled={busy} className={button}>{busy ? "Refreshing…" : "Refresh Knowledge Base"}</button>
      <p role="status" className="text-sm text-ax-muted">{result}</p>
    </form>
  );
}
