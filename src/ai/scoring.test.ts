import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectProduct, extractAttributes, PRODUCTS, readPrice, textProblem } from "./attributes";
import { averageLinkage, cut, idx } from "./cluster";
import { productAgreement } from "./scoring";

it("the limitations page states how many kinds of product the rules know", () => {
  expect(readFileSync("docs/LIMITATIONS.md", "utf8")).toContain(
    `know ${Object.keys(PRODUCTS).length} kinds of product`,
  );
});

describe("reading a demand", () => {
  it.each([
    ["Navy hoodie with VIT logo, size L, under 800", "hoodie"],
    ["bottle opener keychain", "keychain"],
    ["Silicone cover for my laptop keyboard", "phone case"],
    ["Bottle of sunscreen, SPF 50", "personal care"],
    ["black hoddie size M", "hoodie"],
    ["insulated botle, 1 litre", "bottle"],
    ["VIT logo on a grey hoodie", "hoodie"],
    ["paani ki botal", "bottle"],
    ["anyone wants campus sippers?", "bottle"],
    ["two phone covers", "phone case"],
    ["collared shirts for presentations", "shirt"],
    ["t shirts for the fest", "t-shirt"],
    ["VIT tee shirt, size M", "t-shirt"],
    ["hooded sweat shirt, navy", "hoodie"],
    ["just in case it rains, a navy hoodie", "hoodie"],
    ["something to cover my head", null],
    ["hodi chahiye", "hoodie"],
    ["college sweatshirt", "hoodie"],
    ["crewneck sweatshirt without hood", "crewneck"],
    ["VIT sweatshirt, no hood", "crewneck"],
    ["crew neck t-shirt", "t-shirt"],
    ["hoodie with a front pocket and strings", "hoodie"],
    ["hoodie strings replacement", "accessory"],
    ["keyboard cleaning kit", "accessory"],
    ["bottle brush", "accessory"],
    ["hooded towel", "towel"],
    ["insulated bottle, straw lid", "bottle"],
    ["fleece top with a hood and drawstrings", null],
    ["Something warm for winter mornings", null],
  ])("%s -> %s", (text, product) => expect(detectProduct(text)).toBe(product));

  it.each<[string, string | null, string[]]>([
    ["not a hoodie", null, ["hoodie"]],
    ["I hate hoodies", null, ["hoodie"]],
    ["I don’t want a VIT hoodie", null, ["hoodie"]],
    ["not looking for a hoodie", null, ["hoodie"]],
    ["anything but a hoodie", null, ["hoodie"]],
    ["hoodie nahi chahiye", null, ["hoodie"]],
    ["no hoodies or t-shirts please", null, ["hoodie", "t-shirt"]],
    ["not a t-shirt, a hoodie", "hoodie", ["t-shirt"]],
    ["hoodie not t-shirt", "hoodie", ["t-shirt"]],
    ["a t-shirt instead of a hoodie", "t-shirt", ["hoodie"]],
    ["hoodie nahi, bottle chahiye", "bottle", ["hoodie"]],
    // a refusal of something else, or no refusal at all
    ["no logo hoodie, please", "hoodie", []],
    ["hoodie with no zip", "hoodie", []],
    ["not too thick hoodie, size M", "hoodie", []],
    ["not a hoodie with a zip", "hoodie", []],
    ["I don't have a hoodie", "hoodie", []],
    ["I have no hoodie", "hoodie", []],
    ["hoodie nahi hai mere paas", "hoodie", []],
    ["why not a hoodie", "hoodie", []],
    ["I don't want to pay more than 700 for a hoodie", "hoodie", []],
  ])("%s: wants %s, turns down %j", (text, product, refused) =>
    expect(extractAttributes(text)).toMatchObject({ product, refused }),
  );

  it("counts a product that is turned down against its pool", () => {
    const pool = { product: "hoodie" };
    expect(productAgreement(extractAttributes("I hate hoodies"), pool)).toBe(-1);
    expect(productAgreement(extractAttributes("warm hoodie"), pool)).toBe(1);
    expect(productAgreement(extractAttributes("steel bottle"), pool)).toBe(-1);
    expect(productAgreement(extractAttributes("something warm"), pool)).toBe(0);
  });

  it.each([
    ["a hoodie and a bottle", "bottle"],
    ["hoodie, size M + a t-shirt", "t-shirt"],
    ["cover for my keyboard and mouse", null],
    ["black and white hoodie", null],
    ["hoodie and hoodie", null],
  ])("%s: also names %s", (text, also) => expect(extractAttributes(text).also).toBe(also));

  it("says when it cannot read a message", () => {
    expect(textProblem("मुझे हुडी चाहिए")).toMatch(/English letters/);
    expect(textProblem("எனக்கு ஹூடி வேண்டும்")).toMatch(/English letters/);
    expect(textProblem("\u{1F9E5}")).toMatch(/few words/);
    expect(textProblem("  a ")).toMatch(/few words/);
    expect(textProblem("mujhe hoodie chahiye")).toBeNull();
    expect(textProblem("hoodie हुडी")).toBeNull();
  });

  it("picks out size, colour, material and price", () => {
    expect(
      extractAttributes("Navy cotton fleece hoodie, embroidered VIT logo, size XL, under ₹1,200, Vellore campus"),
    ).toMatchObject({
      product: "hoodie",
      sizes: ["XL"],
      colours: ["navy"],
      materials: ["cotton", "fleece"],
      customisation: ["embroidery", "campus logo"],
      priceCeiling: 1200,
      campus: "VIT Vellore",
    });
  });
  it.each([
    ["750 tak", 750],
    ["budget 700 hai", 700],
    ["₹640 max", 640],
    ["Rs 260 tops", 260],
    ["size 42", null],
  ])("reads the price in %s", (t, n) => expect(readPrice(t)).toBe(n));
});

/** Textbook O(n³) average linkage, to check the fast version against. */
function slowLinkage(n: number, sim: Float32Array, threshold: number) {
  let groups = Array.from({ length: n }, (_, i) => [i]);
  for (;;) {
    let best = -Infinity,
      a = 0,
      b = 0;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        let s = 0;
        for (const x of groups[i]) for (const y of groups[j]) s += sim[idx(n, x, y)];
        s /= groups[i].length * groups[j].length;
        if (s > best) {
          best = s;
          a = i;
          b = j;
        }
      }
    if (groups.length < 2 || best < threshold) break;
    groups[a] = [...groups[a], ...groups[b]];
    groups = groups.filter((_, i) => i !== b);
  }
  const label = new Int32Array(n);
  groups.forEach((g, k) => g.forEach((i) => (label[i] = k)));
  return label;
}

it("fast clustering gives the same groups as the textbook algorithm", () => {
  let seed = 5;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let round = 0; round < 12; round++) {
    const n = 24,
      pts = Array.from({ length: n }, () => [rnd(), rnd()]),
      sim = new Float32Array((n * (n - 1)) / 2);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) sim[idx(n, i, j)] = 1 - Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    const fast = cut(n, averageLinkage(n, sim), 0.6),
      slow = slowLinkage(n, sim, 0.6);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) expect(fast[i] === fast[j]).toBe(slow[i] === slow[j]);
  }
});
