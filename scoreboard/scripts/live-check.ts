// Runs the quickstart scenarios (specs/001-hackathon-scoreboard/quickstart.md) against a running
// scoreboard through its API, and prints PASS/FAIL with timings. For rehearsals (T079/T080).
//
//   SCOREBOARD_PASSCODE=… npx tsx scripts/live-check.ts http://<offline-scoreboard>
//   SCOREBOARD_HOST_COOKIE=… npx tsx scripts/live-check.ts https://<scoreboard> [--panel <slug>] [--reset]
//
// It refuses to run on a scoreboard that already has teams unless --allow-existing is given, and
// only resets the event data at the end with --reset. Visual checks (sound, animation, the
// projector itself) still need a person: see the quickstart.

const base = process.argv[2]?.replace(/\/$/, "");
const passcode = process.env.SCOREBOARD_PASSCODE;
let hostCookie = process.env.SCOREBOARD_HOST_COOKIE;
const args = process.argv.slice(3);
const panelSlug = args.includes("--panel") ? args[args.indexOf("--panel") + 1] : undefined;
if (!base || (!passcode && !hostCookie)) {
  console.error(
    "Set SCOREBOARD_PASSCODE for an offline scoreboard or SCOREBOARD_HOST_COOKIE for a hosted GitHub session.",
  );
  process.exit(2);
}

let failures = 0;
const results: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  const line = `${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`;
  results.push(line);
  console.log(line);
  if (!ok) failures++;
}

async function call<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: T; text: string }> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(hostCookie ? { cookie: hostCookie } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // plain text
  }
  return { status: res.status, body: parsed as T, text };
}

interface Team {
  id: string;
  name: string;
  slug: string;
  total: number;
  rank: number;
}
const state = async () =>
  (
    await call<{
      rev: number;
      teams: Team[];
      ceremony: { step: unknown; revealed: { categoryId: string }[] };
      openFirsts: { milestoneId: string; firstOpen: boolean }[];
      settings: { scoringClosesAt: string | null };
    }>("GET", "/api/state")
  ).body;
const totals = async () => Object.fromEntries((await state()).teams.map((t) => [t.name, t.total]));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tag = Date.now().toString(36).slice(-4);

async function waitFor(
  what: () => Promise<boolean>,
  timeoutMs: number,
  everyMs = 1000,
): Promise<number | undefined> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await what()) return Date.now() - start;
    await sleep(everyMs);
  }
  return undefined;
}

async function main() {
  console.log(`Live check of ${base} (${new Date().toISOString()})\n`);
  const health = await fetch(`${base}/healthz`);
  check("health check", health.ok);
  if (!hostCookie) {
    const login = await fetch(`${base}/api/host/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passcode }),
      redirect: "error",
    });
    hostCookie = login.headers.getSetCookie()[0]?.split(";", 1)[0];
    if (!login.ok || !hostCookie) throw new Error(`Host sign-in failed: HTTP ${login.status}`);
  }
  const session = await call<{ signedIn: boolean }>("GET", "/api/host/session");
  if (!session.body.signedIn) throw new Error("The host session is invalid or expired.");
  const existing = (await state()).teams.length;
  if (existing > 0 && !args.includes("--allow-existing")) {
    console.error(
      `This scoreboard already has ${existing} teams. Re-run with --allow-existing to add test data anyway.`,
    );
    process.exit(2);
  }
  await call("PATCH", "/api/admin/settings", { scoringOpen: true, scoringClosesAt: null });

  // 1. Register, check in, form teams.
  let t0 = Date.now();
  const people: { id: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const r = await call<{ id: string }>("POST", "/api/admin/people", {
      displayName: `Rehearsal ${i + 1}`,
      githubUsername: i < 9 ? `rehearsal-${tag}-${i}` : undefined,
    });
    people.push(r.body);
  }
  for (const p of people.slice(0, 10))
    await call("PATCH", `/api/admin/people/${p.id}`, { checkedIn: true });
  for (let i = 0; i < 2; i++) {
    people.push(
      (
        await call<{ id: string }>("POST", "/api/admin/people", {
          displayName: `Walk-in ${i + 1}`,
          checkedIn: true,
        })
      ).body,
    );
  }
  const here = [...people.slice(0, 10), ...people.slice(12)];
  const teamNames = ["Shepherds", "Magi", "Angels", "Innkeepers", "Carolers"].map(
    (n) => `${n} ${tag}`,
  );
  const teams: Team[] = [];
  const sizes = [3, 3, 2, 2, 2]; // 12 people checked in, 1–4 per team
  let next = 0;
  for (const [i, name] of teamNames.entries()) {
    const members = here.slice(next, next + sizes[i]!).map((p) => p.id);
    next += sizes[i]!;
    const r = await call<Team>("POST", "/api/admin/teams", {
      name,
      color: "#22c55e",
      emoji: "⭐",
      memberIds: members,
    });
    teams.push(r.body);
  }
  const seenIn = await waitFor(
    async () => (await state()).teams.filter((t) => teamNames.includes(t.name)).length === 5,
    5000,
    200,
  );
  check(
    "1. 12 people, 10 checked in, 2 walk-ins, 5 teams",
    teams.every((t) => t.id),
    `${Date.now() - t0} ms`,
  );
  check(
    "1. teams on the public state at 0 points",
    seenIn !== undefined && Object.values(await totals()).every((v) => v === 0),
    `${seenIn} ms`,
  );

  const [A, B, C, D, E] = teams as [Team, Team, Team, Team, Team];
  const award = (team: Team, milestoneId: string) =>
    call<{ id: number; points: number }>("POST", "/api/admin/awards", {
      teamId: team.id,
      milestoneId,
    });

  // 2. Scoring maths.
  t0 = Date.now();
  const a1 = await award(A, "first-live-url");
  const b1 = await award(B, "first-live-url");
  const c1 = await award(C, "first-live-url");
  check(
    "2. 60 / 50 / 40 for a 40-point milestone",
    [a1.body.points, b1.body.points, c1.body.points].join() === "60,50,40",
  );
  const visible = await waitFor(async () => (await totals())[A.name] === 60, 2000, 100);
  check(
    "2. projector state reflects an award within 2 s",
    visible !== undefined,
    `${visible ?? ">2000"} ms`,
  );
  await call("POST", `/api/admin/awards/${a1.body.id}/undo`);
  let tt = await totals();
  check(
    "2. undo recalculates (B 60, C 50)",
    tt[B.name] === 60 && tt[C.name] === 50 && tt[A.name] === 0,
  );
  check("2. duplicate award refused", (await award(B, "first-live-url")).status === 409);
  await call("PATCH", "/api/admin/settings", { scoringOpen: false });
  check("2. award refused while scoring is closed", (await award(D, "first-push")).status === 423);
  await call("PATCH", "/api/admin/settings", { scoringOpen: true });

  // 3. Celebrations feed (visuals need eyes on /screen).
  const before = (await call<{ maxId: number }>("GET", "/api/projector/events?after=999999999"))
    .body.maxId;
  await award(D, "dev-env-ready");
  await award(E, "dev-env-ready");
  await award(A, "dev-env-ready");
  const feed = (
    await call<{ events: { level: string }[] }>("GET", `/api/projector/events?after=${before}`)
  ).body;
  check(
    "3. three quick awards queue full → banner → toast",
    feed.events.map((e) => e.level).join() === "full,banner,toast",
    feed.events.map((e) => e.level).join(),
  );
  check(
    "3. skip and replay commands accepted",
    (await call("POST", "/api/admin/projector", { action: "skip" })).status === 204 &&
      (await call("POST", "/api/admin/projector", { action: "replay", awardId: b1.body.id }))
        .status === 204,
  );

  // 4. Challenges, bonuses, close.
  const ch = await call<{ id: string }>("POST", "/api/admin/challenges", {
    title: `Rehearsal challenge ${tag}`,
    basePoints: 25,
    durationMin: 5,
  });
  const cA = await call<{ points: number }>("POST", `/api/admin/challenges/${ch.body.id}/awards`, {
    teamId: C.id,
  });
  const cB = await call<{ points: number }>("POST", `/api/admin/challenges/${ch.body.id}/awards`, {
    teamId: D.id,
  });
  check(
    "4. challenge 1st ×1.5, 2nd ×1.25 (38, 31)",
    cA.body.points === 38 && cB.body.points === 31,
  );
  await call("POST", `/api/admin/challenges/${ch.body.id}/end`);
  tt = await totals();
  const bonus = await call("POST", "/api/admin/awards/bonus", {
    teamId: E.id,
    bonusTypeId: "helping-hand",
    reason: "Rehearsal help",
  });
  check(
    "4. +25 bonus, no multiplier",
    bonus.status === 201 && (await totals())[E.name] === tt[E.name]! + 25,
  );
  const beforeCorr = (await call<{ maxId: number }>("GET", "/api/projector/events?after=999999999"))
    .body.maxId;
  await call("POST", "/api/admin/awards/bonus", {
    teamId: E.id,
    bonusTypeId: "correction",
    points: -10,
    reason: "Rehearsal correction",
  });
  const afterCorr = (await call<{ maxId: number }>("GET", "/api/projector/events?after=999999999"))
    .body.maxId;
  check("4. −10 correction makes no celebration", afterCorr === beforeCorr);
  const closesAt = new Date(Date.now() + 3 * 60_000).toISOString();
  await call("PATCH", "/api/admin/settings", { scoringClosesAt: closesAt });
  check("4. close time is on the public state", (await state()).settings.scoringClosesAt !== null);
  await call("PATCH", "/api/admin/settings", { scoringClosesAt: null });
  const open = (await state()).openFirsts;
  check(
    "4. open firsts: first-live-url gone after 1st and 2nd",
    !open.some((o) => o.milestoneId === "first-live-url"),
  );

  // 5. Ceremony.
  await call("POST", "/api/admin/ceremony", { action: "reset" });
  await call("PUT", "/api/admin/winners/judges-pick", { teamId: B.id, note: "Rehearsal note" });
  await call("PUT", "/api/admin/winners/community-impact", { teamId: C.id });
  await call("PUT", "/api/admin/winners/collaboration", { teamId: E.id });
  await call("PUT", "/api/admin/winners/newcomer", { personId: people[0]!.id });
  await call("POST", "/api/admin/winners/door-prize/draw");
  const redraw = await call("POST", "/api/admin/winners/door-prize/draw");
  check("5. random draw and redraw", redraw.status === 200);
  const hidden = await call("GET", "/api/state");
  check("5. winners hidden until revealed", !hidden.text.includes("Rehearsal note"));
  await call("POST", "/api/admin/ceremony", { action: "start" });
  let steps = 1;
  for (; steps < 30; steps++) {
    const s = await state();
    if (
      (s.ceremony.step as { categoryId: string; phase: string } | null)?.phase === "revealed" &&
      (s.ceremony.step as { categoryId: string }).categoryId === "most-points"
    )
      break;
    await call("POST", "/api/admin/ceremony", { action: "next" });
  }
  const final = await state();
  const mp = (final.ceremony as unknown as { current?: { team?: { name: string } } }).current?.team
    ?.name;
  check(
    "5. Most Points last and equals the leader",
    mp === final.teams[0]!.name,
    `${steps} steps, ${mp}`,
  );
  await call("POST", "/api/admin/ceremony", { action: "reset" });

  // 7. Attendee view.
  const detail = await call<{ milestones: { done: boolean; open: string | null }[] }>(
    "GET",
    `/api/teams/${B.slug}`,
  );
  check(
    "7. team page: done and to-do with open markers",
    detail.status === 200 &&
      detail.body.milestones.some((m) => m.done) &&
      detail.body.milestones.some((m) => m.open === "1st"),
  );

  // 8. Launchpad panel (needs a deployed team app whose slug is on the scoreboard).
  if (panelSlug) {
    const onBoard = (await state()).teams.some((t) => t.slug === panelSlug);
    if (!onBoard) {
      const p = await call<{ id: string }>("POST", "/api/admin/people", {
        displayName: `Panel tester ${tag}`,
        checkedIn: true,
      });
      await call("POST", "/api/admin/teams", {
        name: panelSlug,
        color: "#3b82f6",
        emoji: "🚀",
        memberIds: [p.body.id],
      });
    }
    const panel = await call<{
      available: boolean;
      apps: { slug: string; status: string; url: string | null; databaseBytes: number | null }[];
    }>("GET", "/api/admin/launchpad");
    const app = panel.body.apps?.find((a) => a.slug === panelSlug);
    check(
      "8. panel available and lists the app",
      panel.body.available && !!app,
      app ? `${app.status}, db ${app.databaseBytes ?? "?"} B` : panel.text.slice(0, 120),
    );
    check(
      "8. database size visible (pg_read_all_stats)",
      app?.databaseBytes !== null && app?.databaseBytes !== undefined,
    );
    const statusOf = async () =>
      (
        await call<{
          apps: { slug: string; status: string; held: boolean; busy: string | null }[];
        }>("GET", "/api/admin/launchpad")
      ).body.apps.find((a) => a.slug === panelSlug);
    const settle = (want: (a: NonNullable<Awaited<ReturnType<typeof statusOf>>>) => boolean) =>
      waitFor(
        async () => {
          const a = await statusOf();
          return !!a && !a.busy && want(a);
        },
        12 * 60_000,
        10_000,
      );
    const lastResult = async (action: string) =>
      (
        await call<{ recent: { action: string; result: string }[] }>("GET", "/api/admin/launchpad")
      ).body.recent.find((r) => r.action === action)?.result;

    t0 = Date.now();
    await call("POST", `/api/admin/launchpad/${panelSlug}/restart`);
    let took = await settle((a) => a.status === "up");
    check(
      "8. restart → healthy again",
      took !== undefined && (await lastResult("restart")) === "ok",
      `${Math.round((Date.now() - t0) / 1000)} s`,
    );

    t0 = Date.now();
    await call("POST", `/api/admin/launchpad/${panelSlug}/take-offline`);
    took = await settle((a) => a.held);
    const pausedUrl = app?.url;
    const paused = pausedUrl
      ? await waitFor(
          async () => /paused/i.test(await (await fetch(pausedUrl)).text().catch(() => "")),
          8 * 60_000,
          10_000,
        )
      : undefined;
    check(
      "8. take offline → paused page",
      (await lastResult("take-offline")) === "ok" && paused !== undefined,
      `${Math.round((Date.now() - t0) / 1000)} s, ${await lastResult("take-offline")}`,
    );

    t0 = Date.now();
    await call("POST", `/api/admin/launchpad/${panelSlug}/bring-back`);
    took = await settle((a) => !a.held);
    const back = pausedUrl
      ? await waitFor(
          async () => !/paused/i.test(await (await fetch(pausedUrl)).text().catch(() => "paused")),
          8 * 60_000,
          10_000,
        )
      : undefined;
    check(
      "8. bring back → the app returns",
      (await lastResult("bring-back")) === "ok" && back !== undefined,
      `${Math.round((Date.now() - t0) / 1000)} s, ${await lastResult("bring-back")}`,
    );

    t0 = Date.now();
    check(
      "8. reset needs the typed slug",
      (await call("POST", `/api/admin/launchpad/${panelSlug}/reset-database`, { confirm: "nope" }))
        .status === 400,
    );
    await call("POST", `/api/admin/launchpad/${panelSlug}/reset-database`, { confirm: panelSlug });
    took = await settle((a) => a.status === "up");
    check(
      "8. reset database → app healthy",
      (await lastResult("reset-database")) === "ok" && took !== undefined,
      `${Math.round((Date.now() - t0) / 1000)} s, ${await lastResult("reset-database")}`,
    );
  }

  // 9. Export (import is checked on the other machine).
  const exp = await call<{ schemaVersion: number; teams: unknown[] }>("GET", "/api/admin/export");
  check(
    "9. export",
    exp.status === 200 && exp.body.schemaVersion === 1 && exp.body.teams.length >= 5,
  );
  if (process.env.EXPORT_FILE) {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(process.env.EXPORT_FILE, exp.text);
    console.log(`      export saved to ${process.env.EXPORT_FILE}`);
  }

  if (args.includes("--reset")) {
    const r = await call("POST", "/api/admin/reset", { confirm: "RESET" });
    check(
      "9. reset clears the event and keeps the catalog",
      r.status === 204 &&
        (await state()).teams.length === 0 &&
        ((await call<unknown[]>("GET", "/api/admin/milestones")).body as unknown[]).length > 0,
    );
  }

  console.log(`\n${results.length - failures}/${results.length} passed`);
  process.exit(failures ? 1 : 0);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
