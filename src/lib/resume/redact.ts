const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|in|org|net|io|dev|me|co|ai|app)(?:\/\S*)?/gi;
const EMAIL = /[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/g;
const PHONE_LIKE = /(?:\+|\(|\b)\d[\d\s().-]{8,}\d\b/g;
const PERSONAL_LINE = /^\s*(?:full name|name|father'?s? name|mother'?s? name|date of birth|dob|gender|marital status|passport|aadhaar|pan)\b.*$/gim;
const STREET = /\b(?:flat|plot|door|house|h\.? ?no|d\.? ?no|street|st\.|road|rd\.?|lane|apartments?|apts?|floor|block|sector|colony|nagar|layout|cross|main|near|opp(?:osite)?|residency|towers?|heights|enclave|villas?|society|complex|building|phase)\b/i;
const NOT_A_NAME = /\b(?:resume|curriculum|vitae|cv|engineer|developer|manager|analyst|scientist|designer|consultant|intern|student|summary|profile|objective|skills|experience|education)\b/i;

const digits = (text: string) => text.replace(/\D/g, "");

/** Year ranges such as "2015 - 2019, 2020" have many digits too, so they are kept. */
function hidePhone(match: string) {
  const count = digits(match).length;
  const onlyYears = (match.match(/\d+/g) ?? []).every((group) => /^(?:19|20)\d\d$/.test(group));
  return count >= 10 && count <= 13 && !onlyYears ? "" : match;
}

/** For chat text on the dashboard. The Alumnx address is public, so it stays. */
export const maskContacts = (text: string) =>
  text
    .replace(EMAIL, (email) => (/@alumnx\.com$/i.test(email) ? email : "[email hidden]"))
    .replace(PHONE_LIKE, (match) => (hidePhone(match) === "" ? "[phone hidden]" : match));

/** Keeps the city and country of an address line, because job matching needs them. */
function hideStreet(line: string) {
  const isAddress = /\b\d{3}\s?\d{3}\b/.test(line) || /^\s*address\b/i.test(line);
  if (!isAddress) return line;
  return line
    .replace(/^\s*address\s*:?/i, "")
    .split(",")
    .map((part) => part.replace(/[\s-]*\b\d{3}\s?\d{3}\b/, "").trim())
    .filter((part) => part && !/\d/.test(part) && !STREET.test(part))
    .slice(-3)
    .join(", ");
}

/** The first line of most resumes is the name: 2 to 4 capitalised words and nothing else. */
function findName(text: string) {
  const first = text.split("\n").find((line) => line.trim())?.trim() ?? "";
  const name = first.split(/\s*[|,•–]\s*|\s{3,}/)[0]!;
  return /^(?:\p{Lu}[\p{L}'.-]*\s+){1,3}\p{Lu}[\p{L}'.-]*$/u.test(name) && !NOT_A_NAME.test(name) ? name : null;
}

/** Removes the name, email, phone, links and street address before anything is stored or sent. */
export function redact(text: string): string {
  const name = findName(text);
  let clean = text;
  if (name) clean = clean.replaceAll(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "gi"), "");
  return clean
    .replace(EMAIL, "")
    .replace(LINK, (match) => (/^(?:https?:|www\.)|\//i.test(match) || /linkedin|github/i.test(match) ? "" : match))
    .replace(PHONE_LIKE, hidePhone)
    .replace(PERSONAL_LINE, "")
    .split("\n")
    .map(hideStreet)
    .filter((line) => /[\p{L}\d]/u.test(line))
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}
