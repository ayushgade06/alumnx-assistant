import { allow } from "@/lib/limits";
import { MAX_FILE_BYTES, readResume, ResumeError } from "@/lib/resume/read";
import { redact } from "@/lib/resume/redact";
import { saveResume } from "@/lib/resume/store";
import { ensureVisitorId } from "@/lib/session";

export const maxDuration = 30;

const problem = (status: number, message: string) => new Response(message, { status });

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES + 10_000) {
    return problem(413, "This file is larger than 4 MB. Please upload a smaller one.");
  }
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return problem(400, "Please choose a file.");

  const visitorId = await ensureVisitorId();
  if (!(await allow([{ key: `resume:visitor:${visitorId}`, max: 10, minutes: 24 * 60 }]))) {
    return problem(429, "You have uploaded a lot of resumes today. Please try again tomorrow.");
  }
  try {
    const redactedText = redact(await readResume(new Uint8Array(await file.arrayBuffer())));
    const fileName = file.name.replace(/[\p{C}/\\]/gu, "").slice(-100) || "resume";
    const resumeId = await saveResume(visitorId, { fileName, fileSize: file.size, redactedText });
    return Response.json({ resumeId, fileName, fileSize: file.size });
  } catch (error) {
    if (error instanceof ResumeError) return problem(422, error.message);
    console.error("Resume upload failed", error instanceof Error ? error.name : "");
    return problem(500, "Something went wrong with this upload. Please try again.");
  }
}
