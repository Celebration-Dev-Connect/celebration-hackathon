// Errors carry a status and a plain-language message; responses are `{ error }` (contracts/http-api.md).

import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    res
      .status(400)
      .json({
        error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input",
      });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the scoreboard. Try again." });
};
