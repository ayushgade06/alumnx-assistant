import { describe, expect, it } from "vitest";
import { parseExperience, parseJobs } from "@/lib/jobs/job";
import { callPortal } from "@/lib/jobs/portal";
import portal from "./fixtures/portal.json";

describe("jobs portal", () => {
  it.each(["post_job", "match_jobs", "get_recent_jobs", "get_alumni_jobs", "", "SEARCH_JOBS_BY_KEYWORD"])(
    "refuses the tool %j",
    async (name) => expect(callPortal(name, {})).rejects.toThrow(/not allowed/),
  );
  it("says so when no link is set", async () => {
    await expect(callPortal("search_jobs_by_keyword", { keyword: "x" })).rejects.toThrow("The jobs portal is not connected.");
  });
  it("reads a keyword result, which has the work mode but no company", () => {
    const jobs = parseJobs(portal.byKeyword);
    expect(jobs).toHaveLength(9);
    expect(jobs[0]).toEqual({
      id: "c2e5b234", url: "https://alumnx.com/jobs/c2e5b234", title: "Product Manager Intern (Founder's Office)",
      company: null, skills: [], minYears: 0, maxYears: 1, workMode: "hybrid", places: [{ city: "Bengaluru", country: "India" }],
    });
    expect(jobs.some((j) => j.workMode === "remote")).toBe(true);
  });
  it("reads a resume result, which has the company and skills but no work mode", () => {
    const [job] = parseJobs(portal.byResume);
    expect(job).toMatchObject({
      id: "7896e8d9", company: "DataBeat", workMode: null, minYears: 0, maxYears: 3,
      skills: ["Python", "SQL", "LangChain", "FastAPI", "LangGraph"],
      places: [{ city: "Hyderabad", country: "India" }, { city: null, country: "India" }],
    });
  });
  it("accepts missing fields and drops jobs without a safe link", () => {
    expect(parseJobs("1. **Engineer**\n   Apply: https://alumnx.com/jobs/aa")).toMatchObject([{ company: null, places: [], minYears: 0 }]);
    expect(parseJobs("1. **Engineer**\n   Apply: abc123")[0]?.url).toBe("https://alumnx.com/jobs/abc123");
    expect(parseJobs("1. **Engineer** at X\n   Location: India")).toEqual([]);
    expect(parseJobs("1. **Engineer**\n   Apply: javascript:alert(1)")).toEqual([]);
    expect(parseJobs(portal.nothing)).toEqual([]);
  });
  it("treats a maximum of 0, or one below the minimum, as not specified", () => {
    expect(parseExperience("Fresher")).toEqual({ minYears: 0, maxYears: null });
    expect(parseExperience("3+ yrs")).toEqual({ minYears: 3, maxYears: null });
    expect(parseExperience("5-0 yrs")).toEqual({ minYears: 5, maxYears: null });
    expect(parseExperience("3-7 yrs")).toEqual({ minYears: 3, maxYears: 7 });
    expect(parseExperience()).toEqual({ minYears: 0, maxYears: null });
  });
});
