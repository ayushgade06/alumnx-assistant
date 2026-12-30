import type { Job } from "./job";

/** What we know about the person or the request. Built from a resume, a search, or both. */
export type Criteria = {
  roles: string[];
  skills: string[];
  years: number | null;
  cities: string[];
  country: string | null;
  /** A city or country the user asked for in this message. */
  askedPlace: string | null;
  remoteOnly: boolean;
};

export const SHORTLIST = 12;
const ENOUGH = 3;

const COUNTRIES: Record<string, string> = {
  usa: "united states", us: "united states", "united states of america": "united states", america: "united states",
  uk: "united kingdom", england: "united kingdom", uae: "united arab emirates", bharat: "india",
};
const CITIES: Record<string, string> = {
  bangalore: "bengaluru", gurgaon: "gurugram", bombay: "mumbai", madras: "chennai", "new delhi": "delhi", secunderabad: "hyderabad",
};
const place = (name: string | null) => {
  const key = name?.trim().toLowerCase() ?? "";
  return COUNTRIES[key] ?? CITIES[key] ?? key;
};

/** "React.js", "ReactJS" and "react" are the same skill. */
const skillKey = (skill: string) => {
  const key = skill.toLowerCase().replace(/[^a-z0-9+#]/g, "");
  return key.length > 4 ? key.replace(/js$/, "").replace(/s$/, "") : key;
};
const words = (text: string): string[] => text.toLowerCase().match(/[a-z0-9+#]+/g) ?? [];

/** The two searches return different fields for the same job, so one fills the gaps of the other. */
export function mergeJobs(jobs: Job[]): Job[] {
  const byId = new Map<string, Job>();
  for (const job of jobs) {
    const seen = byId.get(job.id);
    byId.set(job.id, seen ? {
      ...seen,
      company: seen.company ?? job.company,
      skills: seen.skills.length ? seen.skills : job.skills,
      workMode: seen.workMode ?? job.workMode,
      places: seen.places.length ? seen.places : job.places,
    } : job);
  }
  // The same job can be posted twice under different codes.
  const byTitle = new Map<string, Job>();
  for (const job of byId.values()) {
    const key = job.company ? `${job.title}|${job.company}`.toLowerCase() : job.id;
    if (!byTitle.has(key)) byTitle.set(key, job);
  }
  return [...byTitle.values()];
}

const INTERNSHIP = /\b(?:intern|internship|trainee|apprentice|fresher|freshers|co-op)\b/i;

export function fitsExperience(job: Job, years: number | null, slack = 0) {
  if (years === null) return true;
  if (job.minYears > years + 1 + slack) return false;
  // The portal often leaves the maximum of an internship empty, but its title says enough.
  const maxYears = job.maxYears ?? (INTERNSHIP.test(job.title) ? 1 : null);
  return maxYears === null || maxYears >= years - 3 - slack;
}

const isIn = (job: Job, wanted: string) =>
  job.places.some((p) => place(p.city).split(/,\s*/).includes(wanted) || place(p.country) === wanted);

/** Remote jobs stay. An on-site or hybrid job in another country goes. A job without a place stays. */
export function fitsCountry(job: Job, country: string | null) {
  return !country || job.workMode === "remote" || job.places.length === 0 || isIn(job, place(country));
}

const JUNIOR = /\b(?:intern|internship|trainee|apprentice|fresher|freshers|graduate|co-op|junior|entry)\b/i;
const SENIOR = /\b(?:senior|sr|staff|principal|lead|head|director|vp|architect|manager)\b/i;

/** A simple score from plain facts. The model only orders the best 12 of these. */
export function score(job: Job, c: Criteria): number {
  const jobSkills = new Set(job.skills.map(skillKey));
  const title = words(job.title);
  // Some jobs list no skills, so the title is searched as well.
  const matched = c.skills.filter((s) => jobSkills.has(skillKey(s)) || words(s).every((w) => title.includes(w)));
  let points = Math.min(matched.length, 5) * 3;

  const roleMatch = c.roles.map((role) => {
    const wanted = words(role);
    return wanted.filter((w) => title.includes(w)).length / Math.max(wanted.length, 1);
  });
  points += Math.max(0, ...roleMatch) * 8;

  if (c.years !== null) {
    if (c.years >= 3 && JUNIOR.test(job.title)) points -= 12;
    if (c.years < 3 && SENIOR.test(job.title)) points -= 8;
    if (job.minYears > 0 && job.minYears <= c.years) points += 2;
    if (job.minYears > c.years) points -= 2;
    // Two years asked from someone with twelve is a step down.
    if (c.years - job.minYears > 6 && !(SENIOR.test(job.title) && job.minYears === 0)) points -= 3;
  }
  const cities = c.cities.map(place);
  if (job.places.some((p) => p.city && cities.includes(place(p.city)))) points += 2;
  if (c.country && job.places.length > 0 && !isIn(job, place(c.country))) points -= 3;
  return points;
}

/** Drops unsuitable jobs, keeps the best 12, and says which rule was relaxed when too few are left. */
export function selectJobs(jobs: Job[], c: Criteria): { jobs: Job[]; note: string | null } {
  const asked = c.askedPlace ? place(c.askedPlace) : null;
  const askedCountry = asked && jobs.flatMap((j) => j.places).find((p) => place(p.city) === asked)?.country;
  const base = jobs.filter((job) => (c.remoteOnly ? job.workMode === "remote" : true) && fitsCountry(job, askedCountry || (asked ? null : c.country)));

  const pick = (city: boolean, slack: number) =>
    base.filter((job) => (!city || !asked || isIn(job, asked)) && fitsExperience(job, c.years, slack));
  const steps = [
    { found: pick(true, 0), note: null },
    ...(askedCountry ? [{ found: pick(false, 0), note: `Few jobs in ${c.askedPlace}, so other cities in ${askedCountry} are included.` }] : []),
    ...(c.years !== null ? [{
      found: pick(!askedCountry, 1),
      note: `Few exact matches, so ${askedCountry ? "other cities and " : ""}jobs up to a year outside the usual experience range are included.`,
    }] : []),
  ];
  const { found, note } = steps.find((s) => s.found.length >= ENOUGH) ?? steps.toSorted((a, b) => b.found.length - a.found.length)[0]!;
  const ranked = found.map((job) => ({ job, points: score(job, c) })).sort((a, b) => b.points - a.points);
  return { jobs: ranked.slice(0, SHORTLIST).map((r) => r.job), note: found.length > 0 ? note : null };
}
