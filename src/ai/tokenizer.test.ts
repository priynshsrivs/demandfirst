import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import tokens from "../../data/fixtures/reference-tokens.json";
import vectors from "../../data/fixtures/reference-vectors.json";
import { embedAll } from "../../scripts/lib/embed-node.ts";
import { cosine } from "./scoring";
import { WordPiece } from "./tokenizer";

const wp = new WordPiece(readFileSync("public/model/vocab.txt", "utf8"));

describe("tokenizer against the reference library", () => {
  // The reference drops the closing [SEP] when it truncates; BERT expects it, so
  // over-long input is checked separately.
  const short = tokens.texts.map((text, i) => ({ text, ids: tokens.ids[i] })).filter((x) => x.ids.length < 128);
  it(`gives identical ids for ${short.length} texts`, () => {
    for (const { text, ids } of short) expect(wp.encode(text), text).toEqual(ids);
  });
  it("cuts long input at 128 tokens and still closes it", () => {
    const ids = wp.encode("long ".repeat(400));
    expect([ids.length, ids[0], ids.at(-1)]).toEqual([128, 101, 102]);
  });
});

it("embeds like the reference model", async () => {
  const mine = await embedAll(vectors.texts);
  mine.forEach((v, i) => expect(cosine(v, vectors.vecs[i]), vectors.texts[i]).toBeGreaterThan(0.99));
}, 60_000);
