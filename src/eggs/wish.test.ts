import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { wishFor } from "./wish.ts";

test.each([
  ["75% attendance", /proxy/],
  ["I want a placement!", /cardboard/],
  ["12 LPA package please", /cardboard/],
  ["9.5 CGPA", /400 hours/],
  ["more sleep", /out of stock/],
  ["mujhe neend chahiye", /out of stock/],
  ["ek cutting chai bhai", /without us/],
  ["win the hackathon", /biased/],
  ["Need more time.", /no factory/],
  ["hostel wifi that works", /dares to bid/],
  ["bug-free code", /in bulk/],
])("%s", (text, line) => expect(wishFor(text)).toMatch(line));

test("a thing that can be made is never answered with a joke", () => {
  for (const text of [
    "",
    "chai cup",
    "coffee mug with our club name",
    "bottle to keep my chai hot",
    "sleep mask",
    "shirt for placement interviews",
    "wifi router",
    "notebook for attendance",
    "timer",
    "money plant",
  ])
    expect(wishFor(text), text).toBeNull();

  const corpus = (JSON.parse(readFileSync("src/data/corpus.json", "utf8")) as { rows: [number, string][] }).rows.map(
      (r) => r[1],
    ),
    labelled = readFileSync("data/eval-demands.tsv", "utf8").split(/[\t\r\n]+/),
    // every text on the pages where a demand can be typed, the samples among them
    onPages = ["Ai", "Buyer", "MapPage"].flatMap((page) =>
      [...readFileSync(`src/pages/${page}.tsx`, "utf8").matchAll(/"([^"\n]+)"/g)].map((m) => m[1]),
    );
  expect(corpus.length).toBe(1735);
  expect(labelled.length).toBeGreaterThan(500);
  expect(onPages.length).toBeGreaterThan(60);
  expect([...corpus, ...labelled, ...onPages].filter((t) => wishFor(t))).toEqual([]);
});
