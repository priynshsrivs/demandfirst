import { describe, expect, it } from "vitest";
import { extractAttributes } from "../ai/attributes";
import { CATALOG } from "./catalog";
import { difference, OFFERS, orderSizes, withSize } from "./order-sheet";
import counts from "./pool-counts.json";
import { MAX_TEXT } from "./rules";

describe("what a message asks for", () => {
  it.each<[string, string[]]>([
    ["hoodie, 1 L", ["L"]],
    ["1 L steel bottle", ["1 L"]],
    ["bottle 750ml or 1 litre", ["750 ml", "1 L"]],
    ["hoodie xl", ["XL"]],
    ["2XL hoodie", ["XXL"]],
    ["hoodie, extra large", ["XL"]],
    ["hoodie l size", ["L"]],
    ["Size: M hoodie", ["M"]],
    ["hoodie size 42", ["42"]],
    ["warm hoodie", []],
  ])("sizes in %s", (text, sizes) => expect(extractAttributes(text).sizes).toEqual(sizes));

  it.each<[string, string[]]>([
    ["navy hoodie with VIT in white letters", ["navy"]],
    ["dark blue hoodie", ["navy"]],
    ["black hoodie, white print", ["black"]],
    ["gray hoodie", ["grey"]],
    ["hoodie with a gold logo", []],
  ])("the cloth, not the lettering, in %s", (text, colours) =>
    expect(extractAttributes(text).colours).toEqual(colours),
  );
});

describe("telling a buyer how the order differs", () => {
  it.each<[string, string, string | null]>([
    ["black VIT hoodie, size M", "vit-hoodie", "You asked for black. This order is navy."],
    ["maroon hoodie, size XXXL", "vit-hoodie", "You asked for maroon and size XXXL. This order is navy and S to XXL."],
    ["black or navy hoodie, L", "vit-hoodie", null],
    ["something warm with a hood", "vit-hoodie", null],
    ["any colour except black, hoodie L", "vit-hoodie", null],
    ["black hoodie, not navy", "vit-hoodie", "You asked for black. This order is navy."],
    ["hoodie, but not navy", "vit-hoodie", "You asked for any colour but navy. This order is navy."],
    ["hoodie M, navy nahi", "vit-hoodie", "You asked for any colour but navy. This order is navy."],
    ["steel bottle 750ml", "campus-bottles", "You asked for 750 ml. This order is 1 litre."],
    ["bottle, 750ml or 1L", "campus-bottles", null],
    ["A5 notebooks, 240 pages", "bulk-notebooks", "You asked for 240 pages and A5. This order is 200 pages and A4."],
    ["75% keyboard", "lab-keyboards", "You asked for a 75% layout. This order is a 65% layout."],
    ["black study lamp", "pool-opened-by-you", null],
  ])("%s", (text, pool, said) => expect(difference(text, pool)).toBe(said));

  it("knows when a clothing order still needs a size", () => {
    expect(orderSizes("warm hoodie", "vit-hoodie")).toEqual([]);
    expect(orderSizes("hoodie XXXL", "vit-hoodie")).toEqual([]);
    expect(orderSizes("hoodie, M", "vit-hoodie")).toEqual(["M"]);
  });

  it("adds the chosen size so that it is read back, even to the longest message", () => {
    const long = `warm hoodie ${"please ".repeat(30)}`.slice(0, MAX_TEXT);
    for (const text of ["warm hoodie", "hoodie XXXL", long])
      for (const size of ["S", "XXL"]) {
        const next = withSize(text, size);
        expect(next.length).toBeLessThanOrEqual(MAX_TEXT);
        expect(orderSizes(next, "vit-hoodie")).toEqual([size]);
      }
  });
});

describe("the order sheet", () => {
  it.each(CATALOG.map((c) => [c.id, c] as const))("%s makes what its page says", (id, c) => {
    const page = JSON.stringify([c.title, c.summary, c.spec]).toLowerCase();
    for (const o of OFFERS[id]) expect(page).toContain(o.says.replace(/^a | pages$| layout$/g, "").toLowerCase());
  });

  it.each(counts.map((c) => [c.id, c] as const))("%s: every counted message is in each split once", (_, c) => {
    for (const a of c.asks) expect((a.rows as [string, number][]).reduce((sum, [, n]) => sum + n, 0)).toBe(c.verified);
  });
});
