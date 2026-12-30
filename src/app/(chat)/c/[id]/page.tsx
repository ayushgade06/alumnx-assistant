import { notFound } from "next/navigation";
import { z } from "zod";
import { Chat } from "@/components/chat/chat";
import { loadMessages, ownsConversation } from "@/lib/chats";
import { env } from "@/lib/env";
import { getVisitorId } from "@/lib/session";
import { conversationUsage } from "@/lib/usage";

/** An unknown id is a new chat. It is saved with its first message. */
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const visitorId = await getVisitorId();
  const owned = await ownsConversation(id, visitorId ?? "");
  if (owned === false) notFound();
  const [messages, usage] = owned ? await Promise.all([loadMessages(id), conversationUsage(id)]) : [[], []];
  return <Chat key={id} id={id} initialMessages={messages} initialUsage={usage} rate={env.USD_TO_INR} />;
}
