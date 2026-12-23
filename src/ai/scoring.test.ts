import { describe, expect, it } from "vitest";
import { detectProduct, extractAttributes, readPrice } from "./attributes";
import { averageLinkage, cut, idx } from "./cluster";

describe("reading a demand", () => {
  it.each([
    ["Navy hoodie with VIT logo, size L, under 800", "hoodie"],
    ["bottle opener keychain", "keychain"],
    ["Silicone cover for my laptop keyboard", "phone case"],
    ["Bottle of sunscreen, SPF 50", "personal care"],
    ["black hoddie size M", "hoodie"],
    ["insulated botle, 1 litre", "bottle"],
    ["VIT logo on a grey hoodie", "hoodie"],
    ["Something warm for winter mornings", null],
  ])("%s -> %s", (text, product) => expect(detectProduct(text)).toBe(product));

  it("picks out size, colour, material and price", () => {
    expect(extractAttributes("Navy cotton fleece hoodie, embroidered VIT logo, size XL, under ₹1,200, Vellore campus")).toMatchObject({
      product: "hoodie", sizes: ["XL"], colours: ["navy"], materials: ["cotton", "fleece"], customisation: ["embroidery", "campus logo"], priceCeiling: 1200, campus: "VIT Vellore",
    });
  });
  it.each([["750 tak", 750], ["budget 700 hai", 700], ["₹640 max", 640], ["Rs 260 tops", 260], ["size 42", null]])("reads the price in %s", (t, n) => expect(readPrice(t)).toBe(n));
});

/** Textbook O(n³) average linkage, to check the fast version against. */
function slowLinkage(n: number, sim: Float32Array, threshold: number) {
  let groups = Array.from({ length: n }, (_, i) => [i]);
  for (;;) {
    let best = -Infinity, a = 0, b = 0;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      let s = 0;
      for (const x of groups[i]) for (const y of groups[j]) s += sim[idx(n, x, y)];
      s /= groups[i].length * groups[j].length;
      if (s > best) { best = s; a = i; b = j; }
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
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let round = 0; round < 12; round++) {
    const n = 24, pts = Array.from({ length: n }, () => [rnd(), rnd()]), sim = new Float32Array((n * (n - 1)) / 2);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) sim[idx(n, i, j)] = 1 - Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    const fast = cut(n, averageLinkage(n, sim), 0.6), slow = slowLinkage(n, sim, 0.6);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) expect(fast[i] === fast[j]).toBe(slow[i] === slow[j]);
  }
});
