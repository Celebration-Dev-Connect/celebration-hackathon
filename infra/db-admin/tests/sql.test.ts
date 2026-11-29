import { describe, expect, it } from "vitest";
import {
  connectionString,
  createDatabaseSql,
  createRoleSql,
  dbName,
  DbAdminError,
  dropDatabaseSql,
  generatePassword,
  quoteIdent,
  quoteLiteral,
  secretName,
} from "../src/sql.ts";

describe("db-admin SQL", () => {
  it("derives names from the slug", () => {
    expect(dbName("xmas26", "wise-men")).toBe("xmas26_wise_men");
    expect(secretName("xmas26", "wise-men")).toBe("launchpad/xmas26/wise-men/database-url");
  });

  it.each(["", "Wise-Men", "a;drop", "x".repeat(41), "-x", "x_y"])("rejects slug %j", (slug) => {
    expect(() => dbName("xmas26", slug)).toThrow(DbAdminError);
  });

  it("quotes identifiers and literals", () => {
    expect(quoteIdent('a"b')).toBe('"a""b"');
    expect(quoteLiteral("it's")).toBe("'it''s'");
  });

  it("closes each team database to everyone but its own login", () => {
    const sql = createDatabaseSql("xmas26_wise_men");
    expect(sql).toEqual([
      'CREATE DATABASE "xmas26_wise_men" OWNER "xmas26_wise_men";',
      'REVOKE ALL ON DATABASE "xmas26_wise_men" FROM PUBLIC;',
      'GRANT CONNECT, TEMPORARY ON DATABASE "xmas26_wise_men" TO "xmas26_wise_men";',
    ]);
  });

  it("only ever touches the named team's database and login", () => {
    const statements = [
      ...createRoleSql("xmas26_wise_men", "pw"),
      ...createDatabaseSql("xmas26_wise_men"),
      dropDatabaseSql("xmas26_wise_men"),
    ];
    for (const sql of statements) {
      const identifiers = [...sql.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(identifiers)).toEqual(new Set(["xmas26_wise_men"]));
    }
    expect(dropDatabaseSql("xmas26_wise_men")).toBe(
      'DROP DATABASE IF EXISTS "xmas26_wise_men" WITH (FORCE);',
    );
  });

  it("generates 32-character alphanumeric passwords", () => {
    const pw = generatePassword((n) => new Uint8Array(n).map((_, i) => i * 7));
    expect(pw).toMatch(/^[A-Za-z0-9]{32}$/);
  });

  it("builds a TLS connection string", () => {
    expect(connectionString("xmas26_a", "pw", "db.example")).toBe(
      "postgres://xmas26_a:pw@db.example:5432/xmas26_a?sslmode=require",
    );
  });
});

describe("scoreboard stats grant", () => {
  it("lets the scoreboard read database sizes without connecting to team databases", async () => {
    const { statsGrantSql } = await import("../src/sql.ts");
    expect(statsGrantSql("xmas26_scoreboard")).toBe(
      'GRANT pg_read_all_stats TO "xmas26_scoreboard";',
    );
  });
});
