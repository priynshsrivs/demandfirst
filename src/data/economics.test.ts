import { expect, test } from "vitest";
import { DEFAULTS, economics } from "./economics.ts";

test("the hoodie order, line by line", () => {
  const e = economics(DEFAULTS);
  expect(e.goods).toBe(305_000);
  expect(e.fee).toBe(15_250);
  expect(e.collected).toBe(320_250);
  expect(e.gst).toBeCloseTo(2326.27, 2);
  expect(e.gateway).toBe(6405);
  expect(e.reserve).toBe(3050);
  expect(e.refunds).toBeCloseTo(387.71, 2);
  expect(e.left).toBeCloseTo(2781.02, 2);
});
test("the break-even fee really leaves nothing", () => {
  const { breakEven } = economics(DEFAULTS);
  expect(breakEven).toBeCloseTo(3.86, 2);
  expect(economics({ ...DEFAULTS, fee: breakEven! }).left).toBeCloseTo(0, 6);
});
test("an empty order does not divide by zero", () =>
  expect(economics({ ...DEFAULTS, units: 0 })).toMatchObject({ left: 0, share: 0, breakEven: null }));
