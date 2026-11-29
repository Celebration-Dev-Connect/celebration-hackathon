import { describe, expect, it } from "vitest";
import { score, type ScoringAward, type ScoringInput } from "@/server/domain/scoring";

const M = { first: 1.5, second: 1.25, rest: 1 };
const t0 = Date.parse("2026-12-12T10:00:00Z");
let nextId = 1;

function at(minute: number) {
  return new Date(t0 + minute * 60_000);
}
function milestone(
  teamId: string,
  milestoneId: string,
  minute: number,
  undone = false,
): ScoringAward {
  return {
    id: nextId++,
    teamId,
    kind: "milestone",
    milestoneId,
    challengeId: null,
    bonusPoints: null,
    createdAt: at(minute),
    undoneAt: undone ? at(minute + 1) : null,
  };
}
function bonus(teamId: string, points: number, minute: number): ScoringAward {
  return {
    id: nextId++,
    teamId,
    kind: "bonus",
    milestoneId: null,
    challengeId: null,
    bonusPoints: points,
    createdAt: at(minute),
    undoneAt: null,
  };
}
function challenge(teamId: string, challengeId: string, minute: number): ScoringAward {
  return { ...milestone(teamId, "", minute), kind: "challenge", milestoneId: null, challengeId };
}
function input(
  awards: ScoringAward[],
  points: Record<string, number>,
  teamIds = ["A", "B", "C", "D", "E"],
): ScoringInput {
  return {
    teamIds,
    milestonePoints: new Map(Object.entries(points)),
    challengePoints: new Map([["dark-mode", 25]]),
    awards,
    multipliers: M,
  };
}
const totals = (r: ReturnType<typeof score>) =>
  Object.fromEntries(r.teams.map((t) => [t.teamId, t.total]));

describe("scoring engine (FR-004, FR-005, FR-007; research R3)", () => {
  it("gives 60 / 50 / 40 / 40 for a 40-point milestone", () => {
    const awards = ["A", "B", "C", "D"].map((t, i) => milestone(t, "first-live-url", i));
    const r = score(input(awards, { "first-live-url": 40 }));
    expect(awards.map((a) => r.awards.get(a.id))).toEqual([
      { order: 1, points: 60 },
      { order: 2, points: 50 },
      { order: 3, points: 40 },
      { order: 4, points: 40 },
    ]);
  });

  it("recalculates when an award is undone: the next team moves up", () => {
    const awards = [
      milestone("A", "first-live-url", 0, true), // undone
      milestone("B", "first-live-url", 1),
      milestone("C", "first-live-url", 2),
    ];
    const r = score(input(awards, { "first-live-url": 40 }));
    expect(r.awards.get(awards[0]!.id)).toEqual({ order: null, points: 0 });
    expect(r.awards.get(awards[1]!.id)).toEqual({ order: 1, points: 60 });
    expect(r.awards.get(awards[2]!.id)).toEqual({ order: 2, points: 50 });
  });

  it("rounds to whole points (25 → 38 / 31 / 25)", () => {
    const awards = ["A", "B", "C"].map((t, i) => milestone(t, "form-input", i));
    const r = score(input(awards, { "form-input": 25 }));
    expect(awards.map((a) => r.awards.get(a.id)!.points)).toEqual([38, 31, 25]);
  });

  it("applies no multiplier to bonuses and allows negative corrections", () => {
    const r = score(input([bonus("A", 25, 0), bonus("A", -10, 1)], {}));
    expect(totals(r).A).toBe(15);
  });

  it("scores challenges with multipliers too", () => {
    const awards = [challenge("A", "dark-mode", 0), challenge("B", "dark-mode", 1)];
    const r = score(input(awards, {}));
    expect(awards.map((a) => r.awards.get(a.id)!.points)).toEqual([38, 31]);
  });

  it("breaks same-timestamp races by insert order (id)", () => {
    const a = milestone("A", "first-push", 0);
    const b = { ...milestone("B", "first-push", 0), createdAt: a.createdAt };
    const r = score(input([b, a], { "first-push": 20 }));
    expect(r.awards.get(a.id)!.order).toBe(1);
    expect(r.awards.get(b.id)!.order).toBe(2);
  });

  it("shares ranks on equal totals, ordering by who reached the score first", () => {
    const r = score(
      input([bonus("B", 20, 1), bonus("A", 20, 5), bonus("C", 30, 9)], {}, ["A", "B", "C"]),
    );
    expect(r.teams.map((t) => [t.teamId, t.rank])).toEqual([
      ["C", 1],
      ["B", 2],
      ["A", 2],
    ]);
  });

  it("matches a hand-calculated 20-award scenario exactly (SC-003)", () => {
    const pts = {
      "dev-env-ready": 10,
      "first-push": 20,
      "first-live-url": 40,
      "core-feature": 40,
      persistence: 30,
      "tests-gate-deploy": 50,
    };
    const awards = [
      milestone("A", "dev-env-ready", 1), // A 15
      milestone("B", "dev-env-ready", 2), // B 13 (12.5 → 13)
      milestone("C", "dev-env-ready", 3), // C 10
      milestone("A", "first-push", 4), // A 30
      milestone("C", "first-push", 5), // C 25
      milestone("D", "first-push", 6), // D 20
      milestone("B", "first-live-url", 7), // B 60
      milestone("A", "first-live-url", 8), // A 50
      milestone("D", "first-live-url", 9, true), // undone → 0
      milestone("E", "first-live-url", 10), // E 40 (3rd, after the undo)
      bonus("C", 25, 11), // C +25
      bonus("E", 10, 12), // E +10
      milestone("C", "core-feature", 13), // C 60
      milestone("B", "core-feature", 14), // B 50
      milestone("A", "persistence", 15), // A 45
      milestone("E", "persistence", 16), // E 38 (37.5 → 38)
      challenge("D", "dark-mode", 17), // D 38 (37.5 → 38)
      challenge("A", "dark-mode", 18), // A 31 (31.25 → 31)
      bonus("B", -10, 19), // B −10
      milestone("D", "tests-gate-deploy", 20), // D 75
    ];
    const r = score(input(awards, pts));
    // Hand totals: A 15+30+50+45+31 = 171; B 13+60+50−10 = 113; C 10+25+25+60 = 120;
    //              D 20+38+75 = 133;      E 40+10+38 = 88.
    expect(totals(r)).toEqual({ A: 171, B: 113, C: 120, D: 133, E: 88 });
    expect(r.teams.map((t) => t.teamId)).toEqual(["A", "D", "C", "B", "E"]);
    expect(Object.fromEntries(r.teams.map((t) => [t.teamId, t.completed]))).toEqual({
      A: 4,
      B: 3,
      C: 3,
      D: 2,
      E: 2,
    });
  });
});
