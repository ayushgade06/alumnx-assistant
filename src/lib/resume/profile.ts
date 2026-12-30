import { z } from "zod";

export const profileSchema = z.object({
  summary: z.string().describe("One line about the person's work. No name or contact details."),
  skills: z.array(z.string()).describe("Technical and professional skills, most important first."),
  yearsExperience: z.number().nullable()
    .describe("Total years of professional work, from the dates. Do not count overlapping periods twice. 0 for a student or fresher. Null if unclear."),
  education: z.array(z.string()).describe("Degrees and fields of study."),
  targetRoles: z.array(z.string()).describe("Up to 3 short job titles that suit this person now."),
  cities: z.array(z.string()).describe("Cities where the person lives or wants to work. Empty if not stated."),
  country: z.string().nullable().describe("Country where the person lives. Null if not stated or clear from the city."),
  openToRemote: z.boolean().nullable().describe("Null if not stated."),
});

export type Profile = z.infer<typeof profileSchema>;
