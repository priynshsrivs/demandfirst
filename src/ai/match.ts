// Turns a written demand into a match, the reasons for it, and an honest answer
// to "what would have changed the result?". Every counterfactual is re-run
// through the model, never guessed.
import { attributeTokens, detectProduct, extractAttributes, type Attributes } from "./attributes.ts";
import { embed, nearest } from "./engine.ts";
import mapPoints from "../data/map-points.json" with { type: "json" };
import seedProfiles from "./profiles.json" with { type: "json" };
import {
  buildProfile,
  MATCH_THRESHOLD,
  productAgreement,
  scorePools,
  WEIGHTS,
  type PoolProfile,
  type PoolScore,
} from "./scoring.ts";
import { isOpen } from "../data/pricing.ts";
import type { Pool } from "../data/types.ts";

export interface Reason {
  label: string;
  detail: string;
  points: number;
}
export interface WhatIf {
  change: string;
  text: string;
  outcome: string;
  matched: boolean;
}
export interface MatchResult {
  text: string;
  /** "keywords" means the model could not run and only the product rule was used */
  method: "model" | "keywords";
  ms: number;
  attrs: Attributes;
  threshold: number;
  scores: PoolScore[];
  match: PoolScore | null;
  reasons: Reason[];
  /** corpus row numbers of the most similar demands */
  neighbours: { i: number; sim: number }[];
  /** where the demand lands on the 2D map, 0 to 1000 */
  at: [number, number];
}

const profileCache = new Map<string, PoolProfile>();
/** Seed pools come with a profile; a pool opened in this session gets one from its title. */
async function profilesFor(pools: Pool[]): Promise<PoolProfile[]> {
  const out: PoolProfile[] = [];
  for (const p of pools) {
    const seeded = seedProfiles.find((x) => x.poolId === p.id) as PoolProfile | undefined;
    if (seeded) {
      out.push(seeded);
      continue;
    }
    const key = `${p.id}/${p.title}`;
    if (!profileCache.has(key)) {
      const e = await embed([p.title]);
      profileCache.set(
        key,
        buildProfile(p.id, [
          { id: p.id, text: p.title, attrs: extractAttributes(p.title), vec: e?.vecs[0] ?? new Float32Array(0) },
        ]),
      );
    }
    out.push(profileCache.get(key)!);
  }
  return out;
}

const titleOf = (pools: Pool[], id: string) => pools.find((p) => p.id === id)?.title ?? "that pool";

/** "a hoodie", "an umbrella", "footwear" */
export const oneOf = (product: string) =>
  /^(?:trousers|footwear|audio|bedding|personal care|sports gear)$/.test(product)
    ? product
    : `${/^[aeiou]/.test(product) ? "an" : "a"} ${product}`;
/** What a message turned down, when it named nothing else and matched nothing: "a hoodie or a t-shirt". */
export const onlyRefused = (r: MatchResult) =>
  !r.match && !r.attrs.product && r.attrs.refused.length ? r.attrs.refused.map(oneOf).join(" or ") : null;

function explain(
  top: PoolScore,
  matched: boolean,
  attrs: Attributes,
  pools: Pool[],
  method: MatchResult["method"],
): Reason[] {
  const pool = pools.find((p) => p.id === top.poolId)!;
  const r: Reason[] = [];
  if (method === "model")
    r.push({
      label: "Meaning",
      detail: `${top.cos.toFixed(2)} similar to the average demand in ${matched ? "this pool" : `the closest pool, ${pool.title}`}`,
      points: WEIGHTS.cos * top.cos,
    });
  if (top.product === 1)
    r.push({ label: "Product", detail: `both ask for ${oneOf(attrs.product!)}`, points: WEIGHTS.product });
  else if (top.product === -1)
    r.push({
      label: "Product",
      detail: attrs.product
        ? `you asked for ${oneOf(attrs.product)}, this pool makes ${oneOf(pool.product)}`
        : `you turned down ${oneOf(pool.product)}`,
      points: -WEIGHTS.product,
    });
  else
    r.push({
      label: "Product",
      detail: attrs.refused.length
        ? "you turned one down and named no other, so meaning decides"
        : "no product word on our list, so meaning decides",
      points: 0,
    });
  const named = attributeTokens(attrs).length,
    shared = top.shared.map((t) => t.split(":")[1]);
  r.push({
    label: "Details",
    detail: !named
      ? "you named no product, size or colour"
      : shared.length
        ? `${shared.length} of ${named} ${named === 1 ? "thing" : "things"} you named ${shared.length === 1 ? "is" : "are"} common here: ${shared.join(", ")}`
        : "nothing you named is common here",
    points: WEIGHTS.attr * top.attr,
  });
  return r;
}

async function scoreText(text: string, pools: Pool[], profiles: PoolProfile[], limit?: number | null) {
  const attrs = extractAttributes(text, limit);
  const e = await embed([text]);
  if (e)
    return {
      attrs,
      vec: e.vecs[0],
      ms: e.ms,
      method: "model" as const,
      scores: scorePools({ vec: e.vecs[0], attrs }, profiles),
    };
  // Fallback: the product rule alone. Measured as "keywords" in the evaluation.
  const scores = pools
    .map((p): PoolScore => {
      const product = productAgreement(attrs, p) as -1 | 0 | 1;
      return { poolId: p.id, score: product === 1 ? 1 : 0, cos: 0, attr: 0, product, shared: [] };
    })
    .sort((a, b) => b.score - a.score);
  return { attrs, vec: null, ms: 0, method: "keywords" as const, scores };
}

export async function findPool(text: string, allPools: Pool[], limit?: number | null): Promise<MatchResult> {
  const pools = allPools.filter((p) => isOpen(p));
  const profiles = await profilesFor(pools);
  const { attrs, vec, ms, method, scores } = await scoreText(text, pools, profiles, limit);
  const threshold = method === "model" ? MATCH_THRESHOLD : 0.5;
  const top = scores[0] ?? null,
    matched = !!top && top.score >= threshold;
  const neighbours = vec ? await nearest(vec, 10).catch(() => []) : [];
  return {
    text,
    method,
    ms,
    attrs,
    threshold,
    scores,
    match: matched ? top : null,
    reasons: top ? explain(top, matched, attrs, pools, method) : [],
    neighbours,
    at: place(neighbours, top?.poolId ?? null),
  };
}

/** Among its closest messages. They can sit in several groups, and an average of all would land in the gap between them, so take the group with the most weight. */
function place(neighbours: { i: number; sim: number }[], poolId: string | null): [number, number] {
  const xy = mapPoints.xy as [number, number][];
  if (neighbours.length) {
    const near = neighbours.map((n) => ({ at: xy[n.i], w: Math.exp((n.sim - neighbours[0].sim) * 18) }));
    const groups = near.map((a) => near.filter((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 130)),
      weight = (g: typeof near) => g.reduce((s, n) => s + n.w, 0);
    const group = groups.reduce((a, b) => (weight(b) > weight(a) ? b : a)),
      mean = (k: 0 | 1) => group.reduce((s, n) => s + n.w * n.at[k], 0) / weight(group);
    return [mean(0), mean(1)];
  }
  const k = seedProfiles.findIndex((p) => p.poolId === poolId);
  return k < 0 ? [500, 500] : POOL_CENTRES[k];
}
/** Middle of each seed pool on the map (median, so stragglers do not pull it). */
export const POOL_CENTRES: [number, number][] = (() => {
  const xy = mapPoints.xy as [number, number][];
  let at = 0;
  return seedProfiles.map((p) => {
    const pts = xy.slice(at, (at += p.size)),
      mid = (k: 0 | 1) => pts.map((q) => q[k]).sort((a, b) => a - b)[pts.length >> 1];
    return [mid(0), mid(1)] as [number, number];
  });
})();

const SWAPS: Record<string, string> = {
  hoodie: "t-shirt",
  bottle: "lunchbox",
  notebook: "calculator",
  keyboard: "mouse",
};

/** Edit the text the way a sceptic would, run it again, and report what happened. */
export async function whatIfs(r: MatchResult, allPools: Pool[]): Promise<WhatIf[]> {
  if (r.method !== "model") return [];
  const pools = allPools.filter((p) => isOpen(p)),
    profiles = await profilesFor(pools),
    out: WhatIf[] = [];
  const run = async (change: string, text: string) => {
    const s = await scoreText(text, pools, profiles),
      top = s.scores[0],
      ok = !!top && top.score >= MATCH_THRESHOLD;
    out.push({
      change,
      text,
      matched: ok,
      outcome: ok
        ? `Matches ${titleOf(pools, top.poolId)} at ${top.score.toFixed(2)}`
        : `No match: best is ${titleOf(pools, top.poolId)} at ${top.score.toFixed(2)}, needs ${MATCH_THRESHOLD.toFixed(2)}`,
    });
  };
  const word = productWord(r.text),
    refused = onlyRefused(r);
  if (refused) for (const p of r.attrs.refused) await run(`you did want ${oneOf(p)}`, oneOf(p));
  else if (r.match) {
    const product = pools.find((p) => p.id === r.match!.poolId)!.product;
    if (word) {
      const other = SWAPS[product] ?? "umbrella";
      await run(`“${word}” becomes “${other}”`, r.text.replace(word, other));
      await run(`“${word}” is removed`, r.text.replace(word, "one").replace(/\s+/g, " "));
    } else await run(`“${product}” is named`, `${r.text}, ${product}`);
  } else if (r.scores[0]) {
    const best = pools.find((p) => p.id === r.scores[0].poolId)!;
    await run(
      word ? `“${word}” becomes “${best.product}”` : `“${best.product}” is named`,
      word ? r.text.replace(word, best.product) : `${best.product}, ${r.text}`,
    );
  }
  return out;
}

/** The word in the text that decided the product, as the person typed it. */
function productWord(text: string): string | null {
  const product = detectProduct(text);
  if (!product) return null;
  const words = [...text.matchAll(/[\p{L}-]+/gu)].map((m) => m[0]);
  const pairs = words
    .slice(0, -1)
    .map((w, i) => `${w} ${words[i + 1]}`)
    .filter((p) => text.includes(p));
  return [...words, ...pairs].find((w) => detectProduct(w) === product) ?? null;
}
