import { describe, expect, it } from "vitest";
import { hideJobLinks } from "@/components/chat/markdown";
import { shortenOldResults, type ChatMessage } from "@/lib/ai/tools";
import type { Job } from "@/lib/jobs/job";
import { applyRanking, isAboutResume, searchTerms } from "@/lib/jobs/match";
import { fitsCountry, fitsExperience, mergeJobs, score, selectJobs, SHORTLIST, type Criteria } from "@/lib/jobs/select";

const job = (over: Partial<Job> = {}): Job => ({
  id: "a", title: "Engineer", company: "X", skills: [], minYears: 0, maxYears: null,
  places: [{ city: "Pune", country: "India" }], workMode: "office", url: "https://alumnx.com/jobs/a", ...over,
});
const criteria = (over: Partial<Criteria> = {}): Criteria => ({
  roles: ["Engineer"], skills: [], years: null, cities: [], country: null, askedPlace: null, remoteOnly: false, ...over,
});

describe("experience", () => {
  it("does not drop a job whose maximum is not specified", () => expect(fitsExperience(job({ minYears: 3 }), 12)).toBe(true));
  it("drops a job that needs more than a year extra", () => {
    expect(fitsExperience(job({ minYears: 3 }), 2)).toBe(true);
    expect(fitsExperience(job({ minYears: 4 }), 2)).toBe(false);
  });
  it("drops a job far below a known maximum", () => {
    expect(fitsExperience(job({ maxYears: 2 }), 5)).toBe(true);
    expect(fitsExperience(job({ maxYears: 2 }), 6)).toBe(false);
  });
  it("does not offer an internship to someone with 5 years, even without a maximum", () => {
    expect(fitsExperience(job({ title: "SDE Intern" }), 5)).toBe(false);
    expect(fitsExperience(job({ title: "SDE Intern" }), 1)).toBe(true);
    expect(fitsExperience(job({ title: "Internal Tools Engineer" }), 5)).toBe(true);
  });
  it("keeps everything when the person's years are unknown", () => expect(fitsExperience(job({ minYears: 15 }), null)).toBe(true));
});

describe("place", () => {
  it("drops an on-site job in another country but keeps a remote one", () => {
    const usa = { places: [{ city: "San Francisco", country: "United States" }] };
    expect(fitsCountry(job(usa), "India")).toBe(false);
    expect(fitsCountry(job({ ...usa, workMode: "hybrid" }), "India")).toBe(false);
    expect(fitsCountry(job({ ...usa, workMode: "remote" }), "India")).toBe(true);
    expect(fitsCountry(job(usa), "USA")).toBe(true);
    expect(fitsCountry(job(usa), null)).toBe(true);
  });
  it("prefers the same city without dropping the others", () => {
    const c = criteria({ cities: ["Bangalore"], country: "India" });
    expect(score(job({ places: [{ city: "Bengaluru", country: "India" }] }), c)).toBeGreaterThan(score(job(), c));
    expect(selectJobs([job()], c).jobs).toHaveLength(1);
  });
  it("shows only remote jobs when asked", () => {
    const { jobs } = selectJobs([job(), job({ id: "b", workMode: "remote" }), job({ id: "c", workMode: null })], criteria({ remoteOnly: true }));
    expect(jobs.map((j) => j.id)).toEqual(["b"]);
  });
  it("adds other cities, and says so, when the asked city has too few jobs", () => {
    const jobs = [job({ id: "h", places: [{ city: "Hyderabad", country: "India" }] }), job({ id: "p" }), job({ id: "q" }),
      job({ id: "u", places: [{ city: "Austin", country: "United States" }] })];
    const result = selectJobs(jobs, criteria({ askedPlace: "Hyderabad" }));
    expect(result.jobs.map((j) => j.id).sort()).toEqual(["h", "p", "q"]);
    expect(result.note).toMatch(/other cities in India/);
  });
  it("relaxes experience by one year when too few are left, and says so", () => {
    const result = selectJobs([job({ minYears: 4 })], criteria({ years: 2 }));
    expect(result.jobs).toHaveLength(1);
    expect(result.note).toMatch(/a year/);
  });
});

describe("merging and scoring", () => {
  it("joins the two halves of the same job", () => {
    const merged = mergeJobs([job({ company: null, workMode: "remote" }), job({ workMode: null, skills: ["Python"] })]);
    expect(merged).toMatchObject([{ company: "X", workMode: "remote", skills: ["Python"] }]);
  });
  it("removes a job posted twice under different codes, but not two jobs with an unknown company", () => {
    expect(mergeJobs([job(), job({ id: "b" })])).toHaveLength(1);
    expect(mergeJobs([job({ company: null }), job({ id: "b", company: null })])).toHaveLength(2);
  });
  it("puts matching skills first, also when only the title shows them", () => {
    const c = criteria({ skills: ["React.js"], roles: ["Frontend Developer"] });
    expect(score(job({ skills: ["React"] }), c)).toBeGreaterThan(score(job(), c));
    expect(score(job({ title: "React Engineer" }), criteria({ skills: ["React"], roles: [] }))).toBeGreaterThan(0);
  });
  it("does not put internships first for a manager, or director roles for a fresher", () => {
    expect(score(job({ title: "Engineer Intern" }), criteria({ years: 12 }))).toBeLessThan(score(job(), criteria({ years: 12 })));
    expect(score(job({ title: "Director of Engineer" }), criteria({ years: 0 }))).toBeLessThan(score(job(), criteria({ years: 0 })));
  });
  it("keeps the best 12", () => {
    const many = Array.from({ length: 30 }, (_, i) => job({ id: String(i) }));
    expect(selectJobs(many, criteria()).jobs).toHaveLength(SHORTLIST);
  });
});

describe("the model's ranking", () => {
  it("never shows a job link that the model wrote, but keeps the link to the jobs page", () => {
    expect(hideJobLinks("[Link](https://alumnx.com/jobs/83940212) https://www.alumnx.com/jobs/1ea751d2")).toBe("Link (see the job card)");
    expect(hideJobLinks("See https://alumnx.com/jobs")).toBe("See https://alumnx.com/jobs");
  });
  it("does not send earlier job links back to the model", () => {
    const message = { id: "m", role: "assistant", parts: [{
      type: "tool-search_jobs", toolCallId: "1", state: "output-available", input: { keywords: "x" },
      output: { note: null, jobs: [{ ...job(), fit: null, why: [], missing: [] }] },
    }] } as ChatMessage;
    const text = JSON.stringify(shortenOldResults(message));
    expect(text).toContain("Engineer at X");
    expect(text).not.toContain("alumnx.com");
  });
  it("drops an unknown or repeated id and keeps the portal's own link", () => {
    const row = { fit: "Good" as const, why: ["1", "2", "3"], missing: [] };
    const cards = applyRanking([job()], [{ id: "evil", ...row }, { id: "a", ...row }, { id: "a", ...row }]);
    expect(cards).toMatchObject([{ id: "a", url: "https://alumnx.com/jobs/a", why: ["1", "2"] }]);
  });
});

it("searches every role in a list", () => expect(searchTerms("AI Engineer, Data Scientist")).toEqual(["ai engineer", "data scientist", "ai", "data"]));

it("also searches single words, because the portal matches exact phrases", () => {
  expect(searchTerms("python developer")).toEqual(["python developer", "python"]);
  expect(searchTerms("React, Node.js jobs")).toEqual(["react", "node.js"]);
  expect(searchTerms("engineer")).toEqual(["engineer"]);
});

it("searches with the resume again only when a follow-up is about the resume's roles", () => {
  const profile = { targetRoles: ["Frontend Developer", "React Developer"] };
  expect(isAboutResume("frontend developer, Senior Frontend Engineer", profile)).toBe(true);
  expect(isAboutResume("Marketing Manager", profile)).toBe(false);
  expect(isAboutResume("Frontend Developer", null)).toBe(false);
});
