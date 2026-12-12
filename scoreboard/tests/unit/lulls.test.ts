import { describe, expect, it } from "vitest";
import { lulls, pickLull } from "@/lib/lulls";

describe("pickLull", () => {
  it("never repeats the previous scene", () => {
    for (let previous = 0; previous < lulls.length; previous++) {
      for (const r of [0, 0.2, 0.5, 0.8, 0.9999]) {
        const next = pickLull(previous, () => r);
        expect(next).not.toBe(previous);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(lulls.length);
      }
    }
  });

  it("can reach every other scene", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(pickLull(0));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("starts anywhere", () => {
    expect(pickLull(undefined, () => 0)).toBe(0);
    expect(pickLull(undefined, () => 0.9999)).toBe(lulls.length - 1);
  });

  it("includes the four crowd-pleasers", () => {
    expect(lulls.map((l) => l.id)).toEqual(["shepherd", "camels", "meteor", "sleigh"]);
  });
});
