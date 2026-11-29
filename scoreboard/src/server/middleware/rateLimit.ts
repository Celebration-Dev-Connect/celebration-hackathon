// A tiny in-memory limiter: enough for one passcode form at a ~15-person event (research R7).

import type { Request, RequestHandler } from "express";
import { AppError } from "./errors";

export function rateLimit({
  limit,
  windowMs,
  key = (req) => req.ip ?? "unknown",
}: {
  limit: number;
  windowMs: number;
  key?: (request: Request) => string;
}): RequestHandler {
  const hits = new Map<string, number[]>();
  return (req, _res, next) => {
    const bucket = key(req);
    const now = Date.now();
    const recent = (hits.get(bucket) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(bucket, recent);
      return next(new AppError(429, "Too many tries. Wait a minute and try again."));
    }
    recent.push(now);
    hits.set(bucket, recent);
    next();
  };
}
