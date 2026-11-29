import { sign, unsign } from "cookie-signature";
import type { CookieOptions, Request, Response } from "express";
import { z } from "zod";
import type { GitHubConfig } from "../config";

export const GITHUB_SESSION_MS = 30 * 60_000;
const LOG_SESSION = { name: "github_logs", path: "/api/teams" };
const HOST_SESSION = { name: "github_host", path: "/api" };
const sessionFields = {
  org: z.string(),
  expiresAt: z.number().int(),
};
const sessionSchema = z.discriminatedUnion("purpose", [
  z.object({ ...sessionFields, purpose: z.literal("logs") }),
  z.object({ ...sessionFields, purpose: z.literal("host"), userId: z.string().regex(/^\d+$/) }),
]);
type Purpose = z.infer<typeof sessionSchema>["purpose"];

function cookieOptions(path: string): CookieOptions {
  return { httpOnly: true, secure: true, sameSite: "lax", path };
}

export function setGitHubCookie(
  res: Response,
  name: string,
  path: string,
  value: object,
  secret: string,
  maxAge: number,
): void {
  res.cookie(name, sign(JSON.stringify(value), secret), { ...cookieOptions(path), maxAge });
}

export function readGitHubCookie<T>(
  req: Request,
  name: string,
  secret: string,
  schema: z.ZodType<T>,
): T | undefined {
  const cookie: unknown = req.cookies?.[name];
  if (typeof cookie !== "string") return;
  const value = unsign(cookie, secret);
  if (value === false) return;
  try {
    const parsed = schema.safeParse(JSON.parse(value));
    if (parsed.success) return parsed.data;
  } catch {
    // Treat malformed cookies as unsigned requests.
  }
}

export function clearGitHubCookie(res: Response, name: string, path: string): void {
  res.clearCookie(name, cookieOptions(path));
}

export function startGitHubSession(
  res: Response,
  config: GitHubConfig,
  purpose: Purpose,
  userId: string,
): void {
  const { name, path } = purpose === "host" ? HOST_SESSION : LOG_SESSION;
  setGitHubCookie(
    res,
    name,
    path,
    {
      org: config.org,
      purpose,
      expiresAt: Date.now() + GITHUB_SESSION_MS,
      ...(purpose === "host" && { userId }),
    },
    config.sessionSecret,
    GITHUB_SESSION_MS,
  );
}

export function gitHubSession(
  req: Request,
  config: GitHubConfig | undefined,
  purpose: Purpose,
): boolean {
  if (!config) return false;
  const { name } = purpose === "host" ? HOST_SESSION : LOG_SESSION;
  const session = readGitHubCookie(req, name, config.sessionSecret, sessionSchema);
  return (
    session?.purpose === purpose &&
    session.org === config.org &&
    session.expiresAt > Date.now() &&
    (session.purpose === "logs" || config.hostIds.has(session.userId))
  );
}

export function clearGitHubHostSession(res: Response): void {
  clearGitHubCookie(res, HOST_SESSION.name, HOST_SESSION.path);
}
