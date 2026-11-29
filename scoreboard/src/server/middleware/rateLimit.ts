// A tiny in-memory limiter: enough for one passcode form at a ~15-person event (research R7).

import type { RequestHandler } from "express";
import { AppError } from "./errors";

export function rateLimit({
  limit,
  windowMs,
}: {
  limit: number;
  windowMs: number;
}): RequestHandler {
  const hits = new Map<string, number[]>();
  return (req, _res, next) => {
    const key = req.ip ?? "unknown";
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return next(new AppError(429, "Too many tries. Wait a minute and try again."));
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
