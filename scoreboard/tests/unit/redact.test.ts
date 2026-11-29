import { describe, expect, it } from "vitest";
import { redact } from "@/server/domain/redact";

describe("log redaction (FR-020c)", () => {
  it.each([
    [
      "DATABASE_URL=postgres://xmas26_a:S3cr3t!@db.internal:5432/a",
      "DATABASE_URL=postgres://***@db.internal:5432/a",
    ],
    ["connecting to postgresql://u:p@h/db", "connecting to postgresql://***@h/db"],
    ["key sk-ant-api03-abcdefghijklmnop used", "key *** used"],
    ["token ghp_abcdefghijklmnopqrstuvwxyz0123", "token ***"],
    ["pat github_pat_11ABCDEFG0123456789_abcdefghij", "pat ***"],
    ["aws AKIAABCDEFGHIJKLMNOP done", "aws *** done"],
    ["slack xoxb-1234567890-abcdef", "slack ***"],
  ])("redacts %s", (input, expected) => {
    expect(redact(input)).toBe(expected);
  });

  it("leaves ordinary lines alone", () => {
    const line = "GET /api/items 200 12ms (skip-link, task-list, postgres ready)";
    expect(redact(line)).toBe(line);
  });

  it("redacts every match on a line", () => {
    expect(redact("a=postgres://x:y@h b=postgres://z:w@h")).toBe(
      "a=postgres://***@h b=postgres://***@h",
    );
  });
});
