import { z } from "zod";
import { ownsConversation } from "@/lib/chats";
import { getVisitorId } from "@/lib/session";
import { conversationUsage } from "@/lib/usage";

export async function GET(request: Request) {
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("conversationId")).data;
  const visitorId = await getVisitorId();
  if (!id || !visitorId || !(await ownsConversation(id, visitorId))) {
    return new Response("This chat was not found.", { status: 404 });
  }
  return Response.json(await conversationUsage(id));
}
