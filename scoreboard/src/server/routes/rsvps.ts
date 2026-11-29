import express, { Router, type ErrorRequestHandler } from "express";
import { eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { Deps } from "../app";
import { person, rsvp } from "../db/schema";
import { AppError } from "../middleware/errors";
import { rateLimit } from "../middleware/rateLimit";
import { personInput } from "../services/people";
import { bump } from "../services/revision";

const input = personInput.pick({ displayName: true }).extend({
  requestId: z.uuidv4(),
  dietary: z.string().trim().max(500).optional(),
});

export function publicRsvps({ config, db }: Deps): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.vary("Origin");
    next();
  });
  router.use((req, res, next) => {
    const origin = config.RSVP_ORIGIN;
    if (!origin || !config.RSVP_CLOSES_AT || Date.parse(config.RSVP_CLOSES_AT) <= Date.now())
      throw new AppError(503, "Online hackathon registration is closed.");
    if (req.get("Origin") !== origin) throw new AppError(403, "Registration origin not allowed.");
    res.set("Access-Control-Allow-Origin", origin);
    next();
  });
  router.options("/", (_req, res) => {
    res.set("Access-Control-Allow-Methods", "POST");
    res.set("Access-Control-Allow-Headers", "Content-Type");
    res.status(204).end();
  });
  router.post(
    "/",
    rateLimit({ limit: 40, windowMs: 60_000, key: () => "hackathon-rsvp" }),
    express.json({ limit: "8kb" }),
    async (req, res) => {
      if (!req.is("application/json")) throw new AppError(415, "Expected a registration form.");
      const { displayName, dietary, requestId } = input.parse(req.body);
      try {
        await db.transaction(async (tx) => {
          // The browser UUID and transaction make retries safe without duplicate people.
          const [created] = await tx
            .insert(person)
            .values({ id: requestId, displayName, checkedIn: false })
            .onConflictDoNothing({ target: person.id })
            .returning({ id: person.id });
          if (!created) {
            const [existing] = await tx.select().from(rsvp).where(eq(rsvp.personId, requestId));
            if (!existing) throw new AppError(409, "Refresh the page and try again.");
            return;
          }
          await tx.insert(rsvp).values({ personId: created.id, dietary: dietary || null });
          await bump(tx);
        });
      } catch (error) {
        if (error instanceof AppError) throw error;
        // Database errors may include bound values. Keep the dietary text out of logs.
        throw new AppError(500, "Your RSVP could not be saved.");
      }
      res.status(201).end();
    },
  );
  const invalidBody: ErrorRequestHandler = (error, _req, _res, next) => {
    if (error.status === 400 || error.status === 413) {
      // The JSON parser can attach the submitted body to the exception.
      next(new AppError(error.status, "The registration form could not be read."));
      return;
    }
    next(error);
  };
  router.use(invalidBody);
  return router;
}

export function hostRsvps({ db }: Deps): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/", async (_req, res) => {
    res.json(await db.select().from(rsvp));
  });
  router.delete("/dietary", async (_req, res) => {
    await db.update(rsvp).set({ dietary: null }).where(isNotNull(rsvp.dietary));
    res.status(204).end();
  });
  return router;
}
