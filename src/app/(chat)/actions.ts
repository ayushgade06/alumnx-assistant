"use server";

import { z } from "zod";
import { deleteChat } from "@/lib/chats";
import { getVisitorId } from "@/lib/session";

export async function deleteChatAction(id: string) {
  const visitorId = await getVisitorId();
  if (visitorId && z.uuid().safeParse(id).success) await deleteChat(id, visitorId);
}
