import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AUDIENCE, createTokenVerifier, DeniedError, ISSUER } from "../token.mjs";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const NOW = 1_800_000_000;

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

function token(
  claims: Record<string, unknown> = {},
  header: Record<string, unknown> = {},
  key = privateKey,
) {
  const h = b64({ alg: "RS256", typ: "JWT", kid: "k1", ...header });
  const p = b64({
    iss: ISSUER,
    aud: AUDIENCE,
    iat: NOW - 10,
    nbf: NOW - 10,
    exp: NOW + 300,
    repository: "Celebration-Dev-Connect/xmas26-wise-men",
    repository_owner: "Celebration-Dev-Connect",
    repository_owner_id: "331682221",
    run_id: "42",
    ...claims,
  });
  const s = sign("RSA-SHA256", Buffer.from(`${h}.${p}`), key).toString("base64url");
  return `${h}.${p}.${s}`;
}

function verifier(fetches = { count: 0 }) {
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
  return createTokenVerifier({
    org: "Celebration-Dev-Connect",
    orgId: 331682221,
    prefix: "xmas26",
    now: () => NOW,
    fetchJwks: async () => {
      fetches.count++;
      return { keys: [jwk as never] };
    },
  });
}

describe("GitHub OIDC token checks", () => {
  it("accepts a valid token and derives the slug from the repository claim", async () => {
    await expect(verifier()(token())).resolves.toEqual({
      slug: "wise-men",
      repository: "Celebration-Dev-Connect/xmas26-wise-men",
      runId: "42",
    });
  });

  it("ignores extra claims and accepts an audience list", async () => {
    const caller = await verifier()(
      token({ aud: ["other", AUDIENCE], slug: "other-team", team: "x", ref: "refs/heads/evil" }),
    );
    expect(caller.slug).toBe("wise-men");
  });

  it("accepts a little clock skew", async () => {
    await expect(verifier()(token({ exp: NOW - 30, nbf: NOW + 30 }))).resolves.toBeTruthy();
  });

  it.each([
    ["wrong issuer", { iss: "https://evil.example" }],
    ["wrong audience", { aud: "sts.amazonaws.com" }],
    ["expired", { exp: NOW - 120 }],
    ["no expiry", { exp: undefined }],
    ["future nbf", { nbf: NOW + 120 }],
    ["future iat", { iat: NOW + 120 }],
    ["wrong owner id", { repository_owner_id: "1" }],
    [
      "right owner id, other org name",
      { repository: "Celebration-Dev-Connect-Evil/xmas26-wise-men" },
    ],
    ["repo without the prefix", { repository: "Celebration-Dev-Connect/wise-men" }],
    ["another event's prefix", { repository: "Celebration-Dev-Connect/xmas25-wise-men" }],
    ["the scoreboard", { repository: "Celebration-Dev-Connect/xmas26-scoreboard" }],
    ["invalid slug", { repository: "Celebration-Dev-Connect/xmas26-Wise_Men" }],
    ["slug with a path", { repository: "Celebration-Dev-Connect/xmas26-a/b" }],
    ["no repository", { repository: undefined }],
  ])("denies %s", async (_label, claims) => {
    await expect(verifier()(token(claims))).rejects.toBeInstanceOf(DeniedError);
  });

  it("denies an unknown kid after refetching the keys once", async () => {
    const fetches = { count: 0 };
    const verify = verifier(fetches);
    await verify(token());
    await expect(verify(token({}, { kid: "k2" }))).rejects.toBeInstanceOf(DeniedError);
    expect(fetches.count).toBe(2);
    await verify(token());
    expect(fetches.count).toBe(2); // cached for the warm container
  });

  it("denies a token signed by another key", async () => {
    await expect(verifier()(token({}, {}, other.privateKey))).rejects.toBeInstanceOf(DeniedError);
  });

  it("denies alg none", async () => {
    const t = token();
    const [, p] = t.split(".");
    const none = `${b64({ alg: "none", kid: "k1" })}.${p}.`;
    await expect(verifier()(none)).rejects.toBeInstanceOf(DeniedError);
  });

  it("denies HS256 signed with the public key as the secret", async () => {
    const h = b64({ alg: "HS256", kid: "k1" });
    const p = token().split(".")[1]!;
    const secret = publicKey.export({ format: "pem", type: "spki" });
    const s = createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url");
    await expect(verifier()(`${h}.${p}.${s}`)).rejects.toBeInstanceOf(DeniedError);
  });

  it("denies a tampered payload", async () => {
    const [h, , s] = token().split(".");
    const p = b64({
      iss: ISSUER,
      aud: AUDIENCE,
      exp: NOW + 300,
      repository: "Celebration-Dev-Connect/xmas26-other-team",
      repository_owner_id: "331682221",
    });
    await expect(verifier()(`${h}.${p}.${s}`)).rejects.toBeInstanceOf(DeniedError);
  });

  it.each([undefined, 42, "", "a.b", "not.a.jwt.at.all"])(
    "denies malformed input %j",
    async (t) => {
      await expect(verifier()(t)).rejects.toBeInstanceOf(DeniedError);
    },
  );
});
