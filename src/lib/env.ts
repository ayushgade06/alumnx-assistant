import "server-only";
import { z } from "zod";
import { PRICES } from "./prices";

const optional = z.string().trim().optional().transform((v) => v || undefined);

const schema = z.object({
  GEMINI_FDE_TALENT_HUNT_KEY: z.string().min(1),
  GEMINI_BASE_URL: z.url(),
  // Only models with a known price are allowed, so a cost can always be calculated.
  GEMINI_MODEL: z.enum(Object.keys(PRICES)).default("gemini-3.1-flash-lite"),
  GEMINI_EMBEDDING_MODEL: z.enum(Object.keys(PRICES)).default("gemini-embedding-001"),
  ALUMNX_MCP_URL: optional.pipe(z.url({ protocol: /^https$/ }).optional()),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  DASHBOARD_USER: z.string().min(1),
  DASHBOARD_PASSWORD: z.string().min(8),
  USD_TO_INR: z.coerce.number().positive().default(93.6),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names only: never print the values.
  const names = [...new Set(parsed.error.issues.map((i) => i.path.join(".")))];
  throw new Error(`Missing or invalid settings: ${names.join(", ")}. See .env.example.`);
}

export const env = parsed.data;
