import type { Demand, DemoState } from "@/data/types";
import { bestQuote } from "@/data/store";
import { agglomerate, explainMatch, matchPools, type Cluster, type DemandVec, type PoolCandidate } from "./clustering";
import { CLUSTER_THRESHOLD, embed, MATCH_THRESHOLD, type ProviderId } from "./embeddings";

export interface MatchResult {
  provider: ProviderId;
  ms: number;
  note?: string;
  threshold: number;
  candidates: (PoolCandidate & { reasons: string[] })[];
  match: (PoolCandidate & { reasons: string[] }) | null;
}

/** Embed a new demand plus every pool member, then score it against each open pool. */
export async function findPoolsFor(d: Demand, s: DemoState): Promise<MatchResult> {
  const open = s.pools.filter((p) => p.status === "pooling" || p.status === "bidding");
  const members = s.demands.filter((x) => x.poolId && x.id !== d.id && open.some((p) => p.id === x.poolId));
  const { provider, vectors, ms, note } = await embed([d.text, ...members.map((m) => m.text)]);
  const vec = (i: number) => vectors[i];
  const memberVecs: (DemandVec & { poolId: string })[] = members.map((m, i) => ({ id: m.id, text: m.text, attrs: m.attrs, vec: vec(i + 1), poolId: m.poolId! }));
  const pools = open.map((p) => ({ id: p.id, currentBestPrice: bestQuote(s, p.id)?.quote.price ?? null, members: memberVecs.filter((m) => m.poolId === p.id) }));
  const threshold = MATCH_THRESHOLD[provider];
  const candidates = matchPools({ id: d.id, text: d.text, attrs: d.attrs, vec: vec(0) }, pools).map((c) => ({ ...c, reasons: explainMatch(c, d.attrs, threshold) }));
  const top = candidates[0];
  return { provider, ms, note, threshold, candidates, match: top && top.score >= threshold ? top : null };
}

export interface LabResult {
  provider: ProviderId;
  ms: number;
  note?: string;
  threshold: number;
  clusters: Cluster[];
}

/** Re-cluster every raw demand from scratch, ignoring the pools they currently sit in. */
export async function runClusteringLab(s: DemoState, threshold?: number): Promise<LabResult> {
  const ds = s.demands;
  const { provider, vectors, ms, note } = await embed(ds.map((d) => d.text));
  const t = threshold ?? CLUSTER_THRESHOLD[provider];
  const items: DemandVec[] = ds.map((d, i) => ({ id: d.id, text: d.text, attrs: d.attrs, vec: vectors[i] }));
  return { provider, ms, note, threshold: t, clusters: agglomerate(items, t) };
}
