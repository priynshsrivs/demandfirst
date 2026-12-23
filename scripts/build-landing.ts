// Data for the landing page, taken from the corpus and the real model so nothing
// on that page is typed in by hand.   node scripts/build-landing.ts
import { readFileSync, writeFileSync } from "node:fs";
import { extractAttributes } from "../src/ai/attributes.ts";
import { MATCH_THRESHOLD, scorePools, type PoolProfile } from "../src/ai/scoring.ts";
import { embedAll } from "./lib/embed-node.ts";

const corpus = JSON.parse(readFileSync("src/data/corpus.json", "utf8")) as {
  pools: string[];
  rows: [number, string, number, number, number, number][];
};
const profiles = JSON.parse(readFileSync("src/ai/profiles.json", "utf8")) as PoolProfile[];

// ---------- the wall of messages in the scroll story ----------
const HOODIES = 500;
const hoodieRows = corpus.rows.slice(0, HOODIES);
if (hoodieRows.some((r) => r[0] !== 0 || r[5] === 2))
  throw new Error("the first 500 rows must be the verified hoodie demands");
const every = <T>(xs: T[], n: number) =>
  Array.from({ length: n }, (_, i) => xs[Math.floor(((i + 0.5) * xs.length) / n)]);
const short = corpus.rows.map((r, i) => ({ i, pool: r[0], text: r[1] })).filter((r) => r.text.length <= 58);
const texts = [
  ...every(
    short.filter((r) => r.pool === 0 && r.i < HOODIES),
    34,
  ),
  ...every(
    short.filter((r) => r.pool === 1),
    9,
  ),
  ...every(
    short.filter((r) => r.pool === 2),
    9,
  ),
  ...every(
    short.filter((r) => r.pool === 3),
    4,
  ),
  ...every(
    short.filter((r) => r.pool === -1),
    8,
  ),
].map((r) => [r.i, r.text]);
writeFileSync(
  "src/data/story.json",
  JSON.stringify({ texts, limits: hoodieRows.map((r) => r[2]) }).replace(/\],\[/g, "],\n[") + "\n",
);

// ---------- real scores for the "same order, different words" table ----------
const EXAMPLES = [
  "Navy VIT hoodie with embroidered logo, size L, under ₹800",
  "garam pullover chahiye college ke naam ke saath, XL",
  "something warm to throw on for 8 am classes, with a hood",
  "VIT t-shirt for the fest, black, size M",
  "Steel flask that keeps water cold, campus logo",
  "Foldable study lamp with USB charging",
];
const vecs = await embedAll(EXAMPLES);
const scores = EXAMPLES.map((text, i) => {
  const attrs = extractAttributes(text);
  const ranked = scorePools({ vec: vecs[i], attrs }, profiles);
  const hoodie = ranked.find((r) => r.poolId === "vit-hoodie")!;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    text,
    product: attrs.product,
    hoodie: r2(hoodie.score),
    cos: r2(hoodie.cos),
    best: { pool: ranked[0].poolId, score: r2(ranked[0].score) },
    matched: ranked[0].score >= MATCH_THRESHOLD,
  };
});
writeFileSync(
  "src/data/landing-scores.json",
  JSON.stringify(
    {
      note: "Output of all-MiniLM-L6-v2 and the hybrid score, written by scripts/build-landing.ts.",
      threshold: MATCH_THRESHOLD,
      scores,
    },
    null,
    1,
  ) + "\n",
);
for (const s of scores)
  console.log(
    s.hoodie.toFixed(2),
    s.cos.toFixed(2),
    s.product,
    "->",
    s.best.pool,
    s.best.score,
    s.matched,
    "|",
    s.text,
  );
