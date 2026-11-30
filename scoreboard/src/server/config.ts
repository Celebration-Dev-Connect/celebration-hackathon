// Environment configuration, validated once at startup (contracts/deploy.md).

import { createHash } from "node:crypto";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SCOREBOARD_PASSCODE: z.string().min(4).optional(),
  SESSION_SECRET: z.string().optional(),
  SCOREBOARD_AUTH_MODE: z.enum(["hosted", "offline"]).optional(),
  GITHUB_APP_CLIENT_ID: z.string().min(1).optional(),
  GITHUB_APP_CLIENT_SECRET: z.string().min(1).optional(),
  GITHUB_ORG: z
    .string()
    .regex(/^[a-z\d-]+$/i)
    .optional(),
  GITHUB_CALLBACK_URL: z.url().optional(),
  GITHUB_HOST_IDS: z
    .string()
    .regex(/^\d+,\d+$/)
    .optional(),
  GITHUB_SESSION_SECRET: z.string().min(32).optional(),
  LAUNCHPAD_SYNC_TOKEN: z.string().min(32).optional(),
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

export interface GitHubConfig {
  clientId: string;
  clientSecret: string;
  org: string;
  callbackUrl: string;
  hostIds: ReadonlySet<string>;
  sessionSecret: string;
}

export type Config = z.infer<typeof schema> & {
  authMode: "hosted" | "offline";
  offlineSessionSecret?: string;
  github?: GitHubConfig;
};

export function parseConfig(env: Record<string, string | undefined>): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${problems}`);
  }
  const c = parsed.data;
  const authMode = c.SCOREBOARD_AUTH_MODE ?? (c.NODE_ENV === "production" ? "hosted" : "offline");
  if (authMode === "offline") {
    if (!c.SCOREBOARD_PASSCODE) throw new Error("SCOREBOARD_PASSCODE is required in offline mode");
    const offlineSessionSecret =
      c.SESSION_SECRET ??
      createHash("sha256").update(`scoreboard:${c.SCOREBOARD_PASSCODE}`).digest("hex");
    return { ...c, authMode, offlineSessionSecret };
  }

  const {
    GITHUB_APP_CLIENT_ID: clientId,
    GITHUB_APP_CLIENT_SECRET: clientSecret,
    GITHUB_ORG: org,
    GITHUB_CALLBACK_URL: callbackUrl,
    GITHUB_SESSION_SECRET: sessionSecret,
  } = c;
  const hostIds = new Set(c.GITHUB_HOST_IDS?.split(","));
  if (!clientId || !clientSecret || !org || !callbackUrl || !sessionSecret || hostIds.size !== 2)
    return { ...c, authMode };

  const callback = new URL(callbackUrl);
  if (
    callback.protocol !== "https:" ||
    callback.pathname !== "/api/auth/github/callback" ||
    callback.username ||
    callback.password ||
    callback.search ||
    callback.hash
  ) {
    throw new Error("GITHUB_CALLBACK_URL must be the HTTPS scoreboard callback URL");
  }
  return {
    ...c,
    authMode,
    github: { clientId, clientSecret, org, callbackUrl, hostIds, sessionSecret },
  };
}

let cached: Config | undefined;
export function config(): Config {
  return (cached ??= parseConfig(process.env));
}
