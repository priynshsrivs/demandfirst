// Hybrid similarity between demands: meaning (embedding cosine), structure
// (shared attributes) and product agreement. The weights and thresholds live in
// tuning.json, written by scripts/evaluate.ts from the tuning half of the
// labelled set. Nothing here is hand-set.
import { attributeTokens, type Attributes } from "./attributes.ts";
import tuning from "./tuning.json" with { type: "json" };

export interface Weights {
  cos: number;
  attr: number;
  product: number;
}
export const WEIGHTS: Weights = tuning.weights;
export const MATCH_THRESHOLD: number = tuning.match;
export const CLUSTER_THRESHOLD: number = tuning.cluster;

export interface DemandVec {
  id: string;
  text: string;
  attrs: Attributes;
  vec: ArrayLike<number>;
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return 0;
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function centroid(vs: ArrayLike<number>[]): Float32Array {
  const c = new Float32Array(vs[0]?.length ?? 0);
  for (const v of vs) for (let i = 0; i < v.length; i++) c[i] += v[i] / vs.length;
  return c;
}

type Stance = { product: string | null; refused?: string[] };
/** +1 same product, -1 different products or one that is turned down, 0 when either is unknown. */
export function productAgreement(a: Stance, b: Stance) {
  if ((b.product && a.refused?.includes(b.product)) || (a.product && b.refused?.includes(a.product))) return -1;
  if (!a.product || !b.product) return 0;
  return a.product === b.product ? 1 : -1;
}

export function jaccard(a: Iterable<string>, b: Iterable<string>) {
  const A = new Set(a),
    B = new Set(b);
  if (!A.size && !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Pairwise hybrid score, used for clustering from scratch. */
export function pairScore(a: DemandVec, b: DemandVec, w: Weights = WEIGHTS) {
  return (
    w.cos * cosine(a.vec, b.vec) +
    w.attr * jaccard(attributeTokens(a.attrs), attributeTokens(b.attrs)) +
    w.product * productAgreement(a.attrs, b.attrs)
  );
}

/** What a pool looks like to the matcher. Built once from its members. */
export interface PoolProfile {
  poolId: string;
  centroid: ArrayLike<number>;
  product: string | null;
  /** attribute tokens held by at least a tenth of members, with their share */
  tokens: Record<string, number>;
  size: number;
}

export function buildProfile(poolId: string, members: DemandVec[]): PoolProfile {
  const counts = new Map<string, number>(),
    products = new Map<string, number>();
  for (const m of members) {
    for (const t of new Set(attributeTokens(m.attrs))) counts.set(t, (counts.get(t) ?? 0) + 1);
    if (m.attrs.product) products.set(m.attrs.product, (products.get(m.attrs.product) ?? 0) + 1);
  }
  const tokens: Record<string, number> = {};
  for (const [t, c] of [...counts].sort((x, y) => y[1] - x[1]))
    if (c / members.length >= 0.1) tokens[t] = Math.round((c / members.length) * 1000) / 1000;
  return {
    poolId,
    centroid: centroid(members.map((m) => m.vec)),
    product: [...products].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    tokens,
    size: members.length,
  };
}

export interface PoolScore {
  poolId: string;
  score: number;
  cos: number;
  /** share of the demand's own attributes that are common in the pool */
  attr: number;
  product: -1 | 0 | 1;
  shared: string[];
}

/** Score one demand against every pool, best first. */
export function scorePools(
  d: Pick<DemandVec, "vec" | "attrs">,
  pools: PoolProfile[],
  w: Weights = WEIGHTS,
): PoolScore[] {
  const mine = attributeTokens(d.attrs);
  return pools
    .map((p) => {
      const cos = cosine(d.vec, p.centroid);
      const shared = mine.filter((t) => t in p.tokens);
      const attr = mine.length ? shared.length / mine.length : 0;
      const product = productAgreement(d.attrs, p) as -1 | 0 | 1;
      return { poolId: p.poolId, cos, attr, product, shared, score: w.cos * cos + w.attr * attr + w.product * product };
    })
    .sort((a, b) => b.score - a.score);
}
