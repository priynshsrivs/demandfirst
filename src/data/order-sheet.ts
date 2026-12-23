// From messages to an order sheet: what people asked for, and whether the order
// makes it. The counts are in pool-counts.json, written by scripts/build-corpus.ts.
import { extractAttributes } from "../ai/attributes.ts";

export type Kind = "size" | "colour" | "volume" | "pages" | "paper" | "layout";
interface Offer {
  kind: Kind;
  makes: string[];
  /** finishes the sentence "This order is ..." */
  says: string;
}

/** What each order makes. One order is one version, except for clothing sizes. */
export const OFFERS: Record<string, Offer[]> = {
  "vit-hoodie": [
    { kind: "colour", makes: ["navy"], says: "navy" },
    { kind: "size", makes: ["S", "M", "L", "XL", "XXL"], says: "S to XXL" },
  ],
  "campus-bottles": [{ kind: "volume", makes: ["1 L"], says: "1 litre" }],
  "bulk-notebooks": [
    { kind: "pages", makes: ["200 pages"], says: "200 pages" },
    { kind: "paper", makes: ["A4"], says: "A4" },
  ],
  "lab-keyboards": [{ kind: "layout", makes: ["65% layout"], says: "a 65% layout" }],
};

function kindOf(size: string): Kind | null {
  if (/^(?:X{0,3}[SL]|M|\d\d)$/.test(size)) return "size";
  if (/^[AB]\d$/.test(size)) return "paper";
  if (/ (?:L|ml)$/.test(size)) return "volume";
  if (/ pages$/.test(size)) return "pages";
  return / layout$/.test(size) ? "layout" : null;
}

/** The sizes, colours and so on that a message names. */
export function asked(text: string, kind: Kind): string[] {
  const a = extractAttributes(text);
  return kind === "colour" ? a.colours : a.sizes.filter((s) => kindOf(s) === kind);
}

/** The clothing sizes an order comes in, or null when size is not a choice. */
export const sizesOf = (poolId: string) => OFFERS[poolId]?.find((o) => o.kind === "size")?.makes ?? null;

/** The clothing sizes in a message that the order can make. Without one, nobody can cut the cloth. */
export const orderSizes = (text: string, poolId: string) =>
  asked(text, "size").filter((s) => sizesOf(poolId)?.includes(s));

/** Adds a size chosen from the list to the message, inside its 160 characters. */
export const withSize = (text: string, size: string) => `${text.slice(0, 150).trim()}, size ${size}`;

/** Where the order is not what the message asked for, or null: "You asked for black. This order is navy." */
export function difference(text: string, poolId: string): string | null {
  const wanted: string[] = [],
    made: string[] = [];
  for (const o of OFFERS[poolId] ?? []) {
    const want = asked(text, o.kind);
    if (o.kind === "colour" && !want.length) {
      const not = extractAttributes(text).notColours.filter((c) => o.makes.includes(c));
      if (not.length) {
        wanted.push(`any colour but ${not.join(" or ")}`);
        made.push(o.says);
      }
      continue;
    }
    if (!want.length || want.some((w) => o.makes.includes(w))) continue;
    const before = o.kind === "size" ? "size " : o.kind === "layout" ? "a " : "";
    wanted.push(before + want.join(" or "));
    made.push(o.says);
  }
  return wanted.length ? `You asked for ${wanted.join(" and ")}. This order is ${made.join(" and ")}.` : null;
}
