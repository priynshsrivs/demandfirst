import { describe, expect, test } from "vitest";
import { unitsAt, unitsOf } from "../data/pricing.ts";
import { rankedOf } from "../data/rules.ts";
import { createSeedState } from "../data/seed.ts";
import { STEPS, stepsFor } from "./steps.ts";

const at = (id: string) => {
  const s = STEPS.find((x) => x.id === id)!.state(createSeedState(1_800_000_000_000));
  return { s, hoodie: s.pools.find((p) => p.id === "vit-hoodie")! };
};

describe("the guided demo", () => {
  test("fits its time limits", () => {
    expect(STEPS.reduce((t, s) => t + s.seconds, 0)).toBeLessThan(180);
    expect(stepsFor("short").reduce((t, s) => t + s.short!, 0)).toBeLessThanOrEqual(60);
  });
  test("the words match the numbers on screen", () => {
    expect(unitsOf(at("match").hoodie)).toBe(499);
    const { hoodie, s } = at("book");
    expect(unitsOf(hoodie)).toBe(500);
    expect(unitsAt(hoodie, 720)).toBe(200);
    expect(hoodie.excluded.unverified + hoodie.excluded.flagged).toBe(17);
    expect(rankedOf(s, "vit-hoodie")[0].quote.price).not.toBe(610);
    const bid = at("bid");
    expect(rankedOf(bid.s, "vit-hoodie")[0].quote).toMatchObject({ price: 610, makerId: "m-tiruppur" });
    expect(unitsAt(bid.hoodie, 610)).toBe(500);
    const end = at("price");
    expect(end.hoodie.award).toMatchObject({ price: 610, units: 500 });
    expect(end.s.memberships[0].paid).toMatchObject({ goods: 610, fee: 30.5, total: 640.5 });
  });
  test("building a step twice gives the same result, and leaves the seed alone", () => {
    const seed = createSeedState(1_800_000_000_000),
      copy = structuredClone(seed);
    const strip = (x: unknown) => JSON.stringify(x).replace(/"(id|demandId|poolId)":"[da]-[^"]+"/g, "");
    for (const step of STEPS) expect(strip(step.state(seed))).toBe(strip(step.state(seed)));
    expect(seed).toEqual(copy);
  });
});
