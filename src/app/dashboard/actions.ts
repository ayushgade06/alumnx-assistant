"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { correctLogin, endLogin, requireLogin, startLogin } from "@/lib/dashboard/auth";
import { syncKnowledgeBase } from "@/lib/kb/sync";
import { allow, clientIpHash } from "@/lib/limits";

export async function logIn(_: string | null, form: FormData): Promise<string | null> {
  if (!(await allow([{ key: `login:${await clientIpHash()}`, max: 5, minutes: 15 }]))) {
    return "Too many attempts. Please try again in 15 minutes.";
  }
  if (!correctLogin(String(form.get("user") ?? ""), String(form.get("password") ?? ""))) {
    return "The username or password is not correct.";
  }
  await startLogin();
  redirect("/dashboard");
}

export async function logOut() {
  await endLogin();
  redirect("/dashboard/login");
}

export async function refreshKnowledgeBase(): Promise<string> {
  await requireLogin();
  if (!(await allow([{ key: "kb-refresh", max: 6, minutes: 60 }]))) return "It was refreshed several times already. Please wait an hour.";
  try {
    const { total, embedded, removed } = await syncKnowledgeBase();
    revalidatePath("/dashboard");
    return embedded + removed === 0 ? "No changes. It is up to date." : `Done: ${embedded} updated, ${removed} removed, ${total} in total.`;
  } catch {
    return "The refresh did not work. The old version is still in use.";
  }
}
