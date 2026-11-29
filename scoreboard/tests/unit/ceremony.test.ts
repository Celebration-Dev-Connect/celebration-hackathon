import { describe, expect, it } from "vitest";
import {
  applyAction,
  buildSteps,
  mostPoints,
  revealedSoFar,
  type CeremonyCategory,
} from "@/server/domain/ceremony";

const cats: CeremonyCategory[] = [
  { id: "newcomer", type: "side-prize", name: "Newcomer" },
  { id: "door-prize", type: "side-prize", name: "Door prize" },
  { id: "collaboration", type: "judged", name: "Collaboration" },
  { id: "judges-pick", type: "judged", name: "Judges' pick" },
  { id: "most-points", type: "most-points", name: "Most points" },
];

describe("ceremony state machine (FR-023)", () => {
  it("orders steps by the theme, build-up then reveal, Most Points last", () => {
    const steps = buildSteps(
      cats,
      new Set(["newcomer", "door-prize", "collaboration", "judges-pick"]),
      new Set(),
    );
    expect(steps.map((s) => `${s.categoryId}:${s.phase}`)).toEqual([
      "newcomer:buildup",
      "newcomer:revealed",
      "door-prize:buildup",
      "door-prize:revealed",
      "collaboration:buildup",
      "collaboration:revealed",
      "judges-pick:buildup",
      "judges-pick:revealed",
      "most-points:buildup",
      "most-points:revealed",
    ]);
  });

  it("skips awards with no winner and side prizes revealed earlier in the day", () => {
    const steps = buildSteps(
      cats,
      new Set(["newcomer", "door-prize", "judges-pick"]),
      new Set(["door-prize"]),
    );
    expect([...new Set(steps.map((s) => s.categoryId))]).toEqual([
      "newcomer",
      "judges-pick",
      "most-points",
    ]);
  });

  it("keeps Most Points last even if a theme lists it earlier", () => {
    const steps = buildSteps([cats[4]!, cats[3]!], new Set(["judges-pick"]), new Set());
    expect(steps.at(-1)).toEqual({ categoryId: "most-points", phase: "revealed" });
  });

  it("starts, steps, goes back, clamps, and resets", () => {
    expect(applyAction(null, "next", 6)).toBeNull();
    expect(applyAction(null, "start", 6)).toBe(0);
    expect(applyAction(3, "start", 6)).toBe(3);
    expect(applyAction(0, "next", 6)).toBe(1);
    expect(applyAction(5, "next", 6)).toBe(5);
    expect(applyAction(0, "back", 6)).toBe(0);
    expect(applyAction(4, "back", 6)).toBe(3);
    expect(applyAction(4, "reset", 6)).toBeNull();
  });

  it("reveals only categories whose reveal step has been reached", () => {
    const steps = buildSteps(cats, new Set(["newcomer", "judges-pick"]), new Set());
    expect(revealedSoFar(steps, null)).toEqual([]);
    expect(revealedSoFar(steps, 0)).toEqual([]);
    expect(revealedSoFar(steps, 1)).toEqual(["newcomer"]);
    expect(revealedSoFar(steps, 5)).toEqual(["newcomer", "judges-pick", "most-points"]);
  });

  it("gives Most Points to the leaderboard leader and flags ties", () => {
    expect(mostPoints([])).toEqual({ teamId: null, tie: false, tiedWith: [] });
    expect(
      mostPoints([
        { teamId: "A", total: 300, rank: 1 },
        { teamId: "B", total: 250, rank: 2 },
      ]),
    ).toEqual({ teamId: "A", tie: false, tiedWith: [] });
    expect(
      mostPoints([
        { teamId: "B", total: 300, rank: 1 },
        { teamId: "A", total: 300, rank: 1 },
        { teamId: "C", total: 100, rank: 3 },
      ]),
    ).toEqual({ teamId: "B", tie: true, tiedWith: ["A"] });
  });
});
