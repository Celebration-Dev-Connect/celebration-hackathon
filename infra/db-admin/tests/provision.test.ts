import { describe, expect, it } from "vitest";
import { provisionPlan, provisionSql as grouped, type ProvisionAction } from "../src/sql.ts";

const provisionSql = (action: ProvisionAction, n: string, p: string) => {
  const { login, database } = grouped(action, n, p);
  return [...login, ...database];
};

const name = "xmas26_wise_men";
const password = "P4ssw0rdP4ssw0rdP4ssw0rdP4ssw0rd";

describe("db-admin provision plan (contracts/db-provisioner.md)", () => {
  it.each([
    [true, true, "exists", 0],
    [false, false, "create-all", 0],
    [false, true, "create-database", 0],
    [true, false, "needs-host", 3],
  ] as const)(
    "database %s, secret %s → %s (exit %i)",
    (databaseExists, secretExists, action, exitCode) => {
      expect(provisionPlan({ slug: "wise-men", databaseExists, secretExists })).toEqual({
        action,
        exitCode,
      });
    },
  );

  it.each(["scoreboard", "", "Wise-Men", "a;drop", "-x", "x".repeat(41)])(
    "refuses slug %j whatever exists",
    (slug) => {
      for (const databaseExists of [true, false])
        for (const secretExists of [true, false])
          expect(provisionPlan({ slug, databaseExists, secretExists })).toEqual({
            action: "refuse",
            exitCode: 2,
          });
    },
  );

  it("does nothing when it shouldn't create anything", () => {
    for (const action of ["exists", "needs-host", "refuse"] as ProvisionAction[])
      expect(provisionSql(action, name, password)).toEqual([]);
  });

  it("creates login, database, and grants when neither exists", () => {
    const sql = provisionSql("create-all", name, password).join("\n");
    expect(sql).toContain(`CREATE ROLE "${name}" LOGIN PASSWORD`);
    expect(sql).toContain(`CREATE DATABASE "${name}" OWNER "${name}"`);
    expect(sql).toContain(`REVOKE ALL ON DATABASE "${name}" FROM PUBLIC`);
  });

  it("sets the login up before the database, so the secret can be saved in between", () => {
    const { login, database } = grouped("create-all", name, password);
    expect(login.join("\n")).toContain("CREATE ROLE");
    expect(database[0]).toMatch(/^CREATE DATABASE/);
  });

  it("keeps the existing login's password when only the database is missing", () => {
    const sql = provisionSql("create-database", name, password).join("\n");
    expect(sql).toContain(`CREATE DATABASE "${name}" OWNER "${name}"`);
    expect(sql).not.toMatch(/PASSWORD/i);
  });

  it("never drops, never changes a password when the database exists, never grants stats", () => {
    const all: ProvisionAction[] = ["exists", "create-all", "create-database", "needs-host"];
    for (const action of all) {
      const sql = provisionSql(action, name, password).join("\n");
      expect(sql).not.toMatch(/\bDROP\b/i);
      expect(sql).not.toMatch(/pg_read_all_stats/);
    }
    for (const secretExists of [true, false]) {
      const { action } = provisionPlan({ slug: "wise-men", databaseExists: true, secretExists });
      expect(provisionSql(action, name, password).join("\n")).not.toMatch(/PASSWORD/i);
    }
  });
});
