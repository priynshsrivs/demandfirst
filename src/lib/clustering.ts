import { attributeTokens, type Attributes } from "./attributes";
import { centroid, cosine } from "./embeddings";

export interface DemandVec {
  id: string;
  text: string;
  attrs: Attributes;
  vec: number[];
}

const W_COS = 0.7, W_ATTR = 0.2, W_PRODUCT = 0.1;

function productAgreement(a: Attributes, b: Attributes) {
  if (!a.product || !b.product) return 0;
  return a.product === b.product ? 1 : -1;
}

function jaccard(a: string[], b: string[]) {
  const A = new Set(a), B = new Set(b);
  if (!A.size && !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Hybrid pairwise score: semantic cosine + structured attribute agreement. */
export function pairScore(a: DemandVec, b: DemandVec) {
  const cos = cosine(a.vec, b.vec);
  return W_COS * cos + W_ATTR * jaccard(attributeTokens(a.attrs), attributeTokens(b.attrs)) + W_PRODUCT * productAgreement(a.attrs, b.attrs);
}

/** Attribute tokens shared by at least `share` of the members. */
export function commonTokens(members: Attributes[], share = 0.34) {
  const counts = new Map<string, number>();
  for (const m of members) for (const t of new Set(attributeTokens(m))) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].filter(([, c]) => c / members.length >= share).sort((x, y) => y[1] - x[1]).map(([t]) => t);
}

export function dominantProduct(members: Attributes[]) {
  const counts = new Map<string, number>();
  for (const m of members) if (m.product) counts.set(m.product, (counts.get(m.product) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export const prettyToken = (t: string) => {
  const [kind, v] = t.split(":");
  return kind === "product" ? v : kind === "campus" ? v : v;
};

export interface PoolCandidate {
  poolId: string;
  score: number;
  cos: number;
  attrCoverage: number;
  productMatch: number;
  shared: string[];
  variants: string[];
  topMembers: { id: string; text: string; sim: number }[];
  priceOk: boolean | null;
}

export interface PoolForMatching {
  id: string;
  members: DemandVec[];
  currentBestPrice: number | null;
}

/** Score one new demand against every pool. Returns candidates best-first. */
export function matchPools(d: DemandVec, pools: PoolForMatching[]): PoolCandidate[] {
  const mine = attributeTokens(d.attrs);
  return pools
    .filter((p) => p.members.length)
    .map((p) => {
      const c = centroid(p.members.map((m) => m.vec));
      const cos = cosine(d.vec, c); // cosine() normalises, so a non-unit centroid is fine
      const memberAttrs = p.members.map((m) => m.attrs);
      const poolTokens = commonTokens(memberAttrs);
      const shared = mine.filter((t) => poolTokens.includes(t));
      const attrCoverage = mine.length ? shared.length / mine.length : 0;
      const poolProduct = dominantProduct(memberAttrs);
      const productMatch = d.attrs.product && poolProduct ? (d.attrs.product === poolProduct ? 1 : -1) : 0;
      const score = W_COS * cos + W_ATTR * attrCoverage + W_PRODUCT * productMatch;
      const topMembers = p.members
        .map((m) => ({ id: m.id, text: m.text, sim: cosine(d.vec, m.vec) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, 3);
      const variants = [
        ...d.attrs.sizes.map((s) => `size ${s}`),
        ...d.attrs.colours.filter((c) => !poolTokens.includes(`colour:${c}`)).map((c) => `${c} colour`),
      ];
      const priceOk = d.attrs.priceCeiling && p.currentBestPrice ? d.attrs.priceCeiling >= p.currentBestPrice : null;
      return { poolId: p.id, score, cos, attrCoverage, productMatch, shared, variants, topMembers, priceOk };
    })
    .sort((a, b) => b.score - a.score);
}

export interface Cluster {
  members: DemandVec[];
  product: string | null;
  shared: string[];
  cohesion: number; // mean pairwise hybrid score
}

/** Average-linkage agglomerative clustering on the hybrid score. O(n^3) but n is small per city/category shard. */
export function agglomerate(items: DemandVec[], threshold: number): Cluster[] {
  const n = items.length;
  const S: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) S[i][j] = S[j][i] = pairScore(items[i], items[j]);

  let groups: number[][] = items.map((_, i) => [i]);
  const link = (a: number[], b: number[]) => {
    let s = 0;
    for (const i of a) for (const j of b) s += S[i][j];
    return s / (a.length * b.length);
  };
  for (;;) {
    let best = -Infinity, bi = -1, bj = -1;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const l = link(groups[i], groups[j]);
        if (l > best) { best = l; bi = i; bj = j; }
      }
    if (bi < 0 || best < threshold) break;
    groups[bi] = [...groups[bi], ...groups[bj]];
    groups = groups.filter((_, k) => k !== bj);
  }

  return groups
    .map((g) => {
      const members = g.map((i) => items[i]);
      let s = 0, c = 0;
      for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { s += S[g[a]][g[b]]; c++; }
      const attrs = members.map((m) => m.attrs);
      return { members, product: dominantProduct(attrs), shared: commonTokens(attrs, 0.5), cohesion: c ? s / c : 1 };
    })
    .sort((a, b) => b.members.length - a.members.length);
}

/** Human-readable reasons for a match, shown in the "why these were grouped" panel. */
export function explainMatch(c: PoolCandidate, d: Attributes, threshold: number): string[] {
  const out: string[] = [];
  out.push(`Semantic similarity ${c.cos.toFixed(2)} between your text and the pool's centroid embedding.`);
  if (c.productMatch === 1 && d.product) out.push(`Same product detected: ${d.product}.`);
  if (c.productMatch === -1) out.push(`Different product detected, so the match was penalised.`);
  if (c.shared.length) out.push(`Shared attributes: ${c.shared.map(prettyToken).join(", ")}.`);
  if (c.variants.length) out.push(`Kept as variants inside the pool, not a reason to split: ${c.variants.join(", ")}.`);
  if (c.priceOk === true) out.push(`Your price ceiling covers the current best quote.`);
  if (c.priceOk === false) out.push(`Your price ceiling is below the current best quote. You can still join and wait for bids to drop.`);
  out.push(`Hybrid score ${c.score.toFixed(2)} vs match threshold ${threshold.toFixed(2)} (70% embedding, 20% attributes, 10% product).`);
  return out;
}
