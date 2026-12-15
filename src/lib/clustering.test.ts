import { describe, expect, it } from "vitest";
import { createSeedState } from "@/data/seed";
import { extractAttributes } from "./attributes";
import { agglomerate, matchPools, type DemandVec } from "./clustering";
import { CLUSTER_THRESHOLD, MATCH_THRESHOLD, offlineEmbed } from "./embeddings";

const state = createSeedState(0);
const vecs: DemandVec[] = state.demands.map((d) => ({ id: d.id, text: d.text, attrs: d.attrs, vec: offlineEmbed(d.text) }));
const pools = state.pools.map((p) => ({ id: p.id, currentBestPrice: null, members: vecs.filter((v) => state.demands.find((d) => d.id === v.id)!.poolId === p.id) }));

function best(text: string) {
  const d = { id: "x", text, attrs: extractAttributes(text, null), vec: offlineEmbed(text) };
  return matchPools(d, pools)[0];
}

describe("attribute extraction", () => {
  it("pulls product, size, colour, customisation and price", () => {
    const a = extractAttributes("Need a navy hoodie with VIT logo embroidered, size L, under 800");
    expect(a.product).toBe("hoodie");
    expect(a.sizes).toContain("L");
    expect(a.colours).toContain("navy");
    expect(a.customisation).toContain("embroidered logo");
    expect(a.priceCeiling).toBe(800);
    expect(a.campus).toBe("VIT Vellore");
  });
  it("normalises synonyms and capacities", () => {
    const a = extractAttributes("Vacuum insulated flask 1L, stainless, ₹420");
    expect(a.product).toBe("bottle");
    expect(a.sizes).toContain("1L");
    expect(a.materials).toContain("stainless steel");
    expect(a.priceCeiling).toBe(420);
  });
});

describe("offline clustering", () => {
  it("recovers the seeded pools and leaves noise unclustered", () => {
    const clusters = agglomerate(vecs, CLUSTER_THRESHOLD.offline);
    const big = clusters.filter((c) => c.members.length > 1);
    if (process.env.DEBUG) for (const c of clusters) console.log(c.members.length, c.product, c.cohesion.toFixed(2), c.members.map((m) => m.text.slice(0, 30)).join(" | "));
    expect(big.map((c) => c.product).sort()).toEqual(["bottle", "hoodie", "keyboard", "notebook"]);
    for (const c of big) expect(new Set(c.members.map((m) => state.demands.find((d) => d.id === m.id)!.poolId)).size).toBe(1);
  });

  it("matches new demands to the right pool", () => {
    const cases: [string, string | null][] = [
      ["Navy VIT hoodie with embroidered logo, size L, under ₹800", "vit-hoodie"],
      ["sweatshirt with hood for winter, college crest", "vit-hoodie"],
      ["steel water bottle that keeps drinks cold", "campus-bottles"],
      ["A4 long notebooks for semester", "bulk-notebooks"],
      ["mechanical keyboard with brown switches", "lab-keyboards"],
      ["gaming mouse with RGB", null],
      ["wooden study table for hostel room", null],
    ];
    for (const [text, expected] of cases) {
      const b = best(text);
      if (process.env.DEBUG) console.log(text, "->", b.poolId, b.score.toFixed(3), b.cos.toFixed(3));
      if (expected) {
        expect(b.poolId).toBe(expected);
        expect(b.score).toBeGreaterThanOrEqual(MATCH_THRESHOLD.offline);
      } else expect(b.score).toBeLessThan(MATCH_THRESHOLD.offline);
    }
  });
});
