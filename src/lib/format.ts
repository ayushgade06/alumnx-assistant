const IST = "Asia/Kolkata";

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST }).format(new Date(iso)).toUpperCase();

const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(date);

/** "Today", "Yesterday" or "28 Dec 2026", in India time. */
export function formatDay(iso: string) {
  const date = new Date(iso);
  if (dayKey(date) === dayKey(new Date())) return "Today";
  if (dayKey(date) === dayKey(new Date(Date.now() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(date);
}

const money = (symbol: string, value: number) =>
  symbol +
  (value === 0 || value >= 1
    ? value.toFixed(2)
    : value.toLocaleString("en-IN", { maximumSignificantDigits: 2, maximumFractionDigits: 8 }));

export const formatInr = (usd: number, rate: number) => money("₹", usd * rate);
export const formatUsd = (usd: number) => money("$", usd);
export const formatCount = (n: number) => n.toLocaleString("en-IN");
export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const STAGE_NAMES = {
  agent: "Understanding and answering",
  kb_embedding: "Knowledge Base search",
  resume_profile: "Reading the resume",
  job_ranking: "Ranking jobs",
  insight: "Checking question type and mood",
} as const;

export const SENTIMENT_NAMES = { happy: "Happy", neutral: "Neutral", not_happy: "Not happy" } as const;

export const QUESTION_TYPE_NAMES = {
  programs_courses: "Programs and courses",
  admissions_cohorts: "Admissions and cohorts",
  jobs: "Job opportunities",
  career_guidance: "Career guidance",
  about_alumnx: "About Alumnx",
  other: "Other",
} as const;
