import { redirect } from "next/navigation";
import { listChats } from "@/lib/chats";
import { getVisitorId } from "@/lib/session";

/** On a phone this address shows only the chat list. A first visit goes straight to a new chat. */
export default async function Home() {
  const visitorId = await getVisitorId();
  if (!visitorId || (await listChats(visitorId)).length === 0) redirect(`/c/${crypto.randomUUID()}`);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 bg-wa-field p-8 text-center">
      <h2 className="text-2xl font-light">Alumnx AI Labs Assistant</h2>
      <p className="max-w-sm text-sm text-wa-muted">Choose a chat on the left, or start a new one.</p>
    </div>
  );
}
