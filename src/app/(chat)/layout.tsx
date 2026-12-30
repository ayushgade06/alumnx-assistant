import { ChatShell } from "@/components/chat/chat-shell";
import { listChats } from "@/lib/chats";
import { getVisitorId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const visitorId = await getVisitorId();
  return <ChatShell chats={visitorId ? await listChats(visitorId) : []}>{children}</ChatShell>;
}
