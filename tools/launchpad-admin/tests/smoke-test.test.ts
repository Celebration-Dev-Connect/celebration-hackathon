import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createTokenVerifier, DeniedError } from "../../../infra/db-provisioner/token.mjs";
import { currentVersionId, forgedTokens } from "../src/commands/smoke-test.ts";

describe("smoke-test helpers", () => {
  it("reads the AWSCURRENT secret version", () => {
    expect(
      currentVersionId({ VersionIdsToStages: { old: ["AWSPREVIOUS"], v2: ["AWSCURRENT"] } }),
    ).toBe("v2");
    expect(currentVersionId({})).toBeUndefined();
    expect(currentVersionId(undefined)).toBeUndefined();
  });

  it("builds forged tokens the real verifier denies, even with GitHub's key id", async () => {
    const github = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey;
    const jwk = { ...github.export({ format: "jwk" }), kid: "gh-1" };
    const verify = createTokenVerifier({
      org: "Celebration-Dev-Connect",
      orgId: 331682221,
      prefix: "xmas26",
      fetchJwks: async () => ({ keys: [jwk as never] }),
    });
    const tokens = forgedTokens({
      org: "Celebration-Dev-Connect",
      orgId: 331682221,
      prefix: "xmas26",
      slug: "test-forged1",
      kid: "gh-1",
    });
    expect(Object.keys(tokens)).toEqual([
      "self-signed",
      "wrong audience",
      "expired",
      "the scoreboard's repo",
    ]);
    for (const token of Object.values(tokens))
      await expect(verify(token)).rejects.toBeInstanceOf(DeniedError);
  });
});
