// Environment configuration, validated once at startup (contracts/deploy.md).

import { createHash } from "node:crypto";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SCOREBOARD_PASSCODE: z.string().min(4, "SCOREBOARD_PASSCODE must be at least 4 characters"),
  SESSION_SECRET: z.string().optional(),
  RSVP_ORIGIN: z
    .url({ protocol: /^https$/ })
    .refine((url) => new URL(url).origin === url, "must be an HTTPS origin without a path")
    .optional(),
  RSVP_CLOSES_AT: z.iso.datetime().optional(),
  THEME: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .default("default"),
  // Launchpad panel (optional: without these the panel says "unavailable", FR-032).
  AWS_REGION: z.string().optional(),
  LAUNCHPAD_PREFIX: z.string().optional(),
  LAUNCHPAD_CLUSTER: z.string().optional(),
  LAUNCHPAD_PAUSED_IMAGE: z.string().optional(),
  LAUNCHPAD_DB_ADMIN_TASK: z.string().optional(),
  LAUNCHPAD_SUBNETS: z.string().optional(),
  LAUNCHPAD_APPS_SG: z.string().optional(),
});

export type Config = z.infer<typeof schema> & { sessionSecret: string };

export function parseConfig(env: Record<string, string | undefined>): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${problems}`);
  }
  const c = parsed.data;
  // Derive a stable session secret from the passcode if none is given, so changing the passcode
  // signs everyone out.
  const sessionSecret =
    c.SESSION_SECRET ??
    createHash("sha256").update(`scoreboard:${c.SCOREBOARD_PASSCODE}`).digest("hex");
  return { ...c, sessionSecret };
}

let cached: Config | undefined;
export function config(): Config {
  return (cached ??= parseConfig(process.env));
}
