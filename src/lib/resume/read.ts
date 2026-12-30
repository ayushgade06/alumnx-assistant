import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_PAGES = 10;
const MAX_CHARACTERS = 20_000;
const MIN_CHARACTERS = 200;

/** A problem the user can fix. The message is shown in the chat. */
export class ResumeError extends Error {}

/** Looks at the first bytes, because a name can lie. */
function fileType(bytes: Uint8Array) {
  const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (starts(0x25, 0x50, 0x44, 0x46)) return "pdf"; // %PDF
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return "doc";
  if (starts(0x50, 0x4b, 0x03, 0x04) && Buffer.from(bytes).includes("word/document.xml")) return "docx";
  return null;
}

async function readPdf(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes);
  const pages = Array.from({ length: Math.min(pdf.numPages, MAX_PAGES) }, (_, i) => i + 1);
  return (await extractText(pdf, { pages })).text.join("\n");
}

/** Reads the text in memory. The file is never written anywhere. */
export async function readResume(bytes: Uint8Array): Promise<string> {
  if (bytes.length > MAX_FILE_BYTES) throw new ResumeError("This file is larger than 4 MB. Please upload a smaller one.");
  const type = fileType(bytes);
  if (type === "doc") throw new ResumeError("This is an old Word file. Please save it as .docx or PDF and upload it again.");
  if (!type) throw new ResumeError("Please upload your resume as a PDF or Word (.docx) file.");

  let text: string;
  try {
    text = type === "pdf" ? await readPdf(bytes) : (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
  } catch {
    throw new ResumeError("I could not open this file. It may be damaged or have a password.");
  }
  text = text.replace(/\0/g, "").trim();
  if (text.length < MIN_CHARACTERS) {
    throw new ResumeError("I could not find enough text in this file. It may be a scan. Please upload a version with real text.");
  }
  return text.slice(0, MAX_CHARACTERS);
}
