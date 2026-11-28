// The whole app: one Express server that serves both pages and JSON from one container.

import express from "express";
import { theme } from "./theme.ts";

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function createApp() {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  app.get("/", (_req, res) => {
    res.type("html").send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(theme.eventName)}</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem;
             background: #0b1d33; color: #f5f1e6; line-height: 1.5; }
      h1 { color: #f6c945; }
      li { margin: 0.25rem 0; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(theme.greeting)}</h1>
    <p>${escapeHtml(theme.tagline)}</p>
    <ol>${theme.nextSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
  </body>
</html>`);
  });

  // A tiny JSON endpoint to build on.
  app.get("/api/hello", (_req, res) => {
    res.json({ message: theme.greeting });
  });

  return app;
}
