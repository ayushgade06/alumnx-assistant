"use server";
import { revalidatePath } from "next/cache";
import { syncKnowledgeBase } from "@/lib/kb/sync";
import { allow } from "@/lib/limits";

/** Open to everyone. It only reads Alumnx's own document again, and the limit stops overuse. */
export async function refreshKnowledgeBase(): Promise<string> {
  if (!(await allow([{ key: "kb-refresh", max: 6, minutes: 60 }]))) return "It was refreshed several times already. Please wait an hour.";
  try {
    const { total, embedded, removed } = await syncKnowledgeBase();
    revalidatePath("/dashboard");
    return embedded + removed === 0 ? "No changes. It is up to date." : `Done: ${embedded} updated, ${removed} removed, ${total} in total.`;
  } catch {
    return "The refresh did not work. The old version is still in use.";
  }
}
