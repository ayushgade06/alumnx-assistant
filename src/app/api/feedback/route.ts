import { z } from "zod";
import { saveFeedback } from "@/lib/chats";
import { SENTIMENTS } from "@/lib/db";
import { getVisitorId } from "@/lib/session";

const bodySchema = z.object({ messageId: z.uuid(), value: z.enum(SENTIMENTS) });

export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response("This feedback is not valid.", { status: 400 });
  const visitorId = await getVisitorId();
  if (!visitorId || !(await saveFeedback(visitorId, body.data.messageId, body.data.value))) {
    return new Response("This reply was not found.", { status: 404 });
  }
  return new Response(null, { status: 204 });
}
