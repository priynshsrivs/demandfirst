// Embedding providers, tried in order:
//   1. Your own HTTP endpoint (VITE_EMBEDDINGS_URL), e.g. a Supabase Edge Function
//      that holds the API key server-side. No key ever ships in the bundle.
//   2. all-MiniLM-L6-v2 running in the browser via Transformers.js (real
//      sentence embeddings, model fetched from the Hugging Face CDN).
//   3. A deterministic lexical-hash embedding, so the demo never fails offline.

import { PRODUCT_SYNONYMS } from "./attributes";

export type ProviderId = "endpoint" | "minilm" | "offline";
export const PROVIDER_LABEL: Record<ProviderId, string> = {
  endpoint: "Embeddings API",
  minilm: "all-MiniLM-L6-v2 (in-browser)",
  offline: "Offline fallback (lexical hash)",
};

/** Match threshold on the hybrid score, tuned per provider (see clustering.test.ts). */
export const MATCH_THRESHOLD: Record<ProviderId, number> = { endpoint: 0.5, minilm: 0.5, offline: 0.5 };
/** Average-linkage stop threshold for the clustering lab. */
export const CLUSTER_THRESHOLD: Record<ProviderId, number> = { endpoint: 0.42, minilm: 0.42, offline: 0.42 };

export interface EmbedResult {
  provider: ProviderId;
  vectors: number[][];
  ms: number;
  note?: string;
}

// ---------- deterministic offline embedding ----------
const DIM = 384;
const STOP = new Set("a an the and or for with of to in on at by is are am be i we our my need want looking require required please some any that this it from as per under below max budget rs inr each set pack batch class".split(" "));
const SYN: Record<string, string> = {};
for (const [canon, forms] of Object.entries(PRODUCT_SYNONYMS)) for (const f of forms) SYN[f] = canon.replace(/\s+/g, "_");
Object.assign(SYN, { colour: "color", grey: "gray", litre: "l", liter: "l", ltr: "l", embroidery: "embroidered", engraving: "engraved", insulated: "insulated", vacuum: "insulated", stainless: "steel", metal: "steel", recycled: "recycled", registers: "notebook", ruled: "lined", single_line: "lined", hostel: "campus", college: "campus", university: "campus", vit: "campus" });

function fnv1a(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function normaliseTokens(text: string): string[] {
  let t = text.toLowerCase().replace(/₹/g, " ");
  // multi-word synonyms first
  for (const [canon, forms] of Object.entries(PRODUCT_SYNONYMS)) for (const f of forms) if (f.includes(" ")) t = t.split(f).join(` ${canon.replace(/\s+/g, "_")} `);
  return t
    .replace(/[^a-z0-9_%\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w))
    .map((w) => SYN[w] ?? (w.length > 4 && w.endsWith("s") ? (SYN[w.slice(0, -1)] ?? w.slice(0, -1)) : w));
}

const PRODUCT_TOKENS = new Set(Object.keys(PRODUCT_SYNONYMS).map((k) => k.replace(/\s+/g, "_")));

export function offlineEmbed(text: string): number[] {
  const v = new Float64Array(DIM);
  const add = (feat: string, w: number) => {
    const h = fnv1a(feat);
    v[h % DIM] += (h & 0x80000000 ? -1 : 1) * w;
  };
  const toks = normaliseTokens(text);
  for (const w of toks) {
    add(`w:${w}`, PRODUCT_TOKENS.has(w) ? 3.2 : 1);
    if (w.length >= 4) for (let i = 0; i + 3 <= w.length; i++) add(`c:${w.slice(i, i + 3)}`, 0.25);
  }
  for (let i = 0; i + 1 < toks.length; i++) add(`b:${toks[i]}_${toks[i + 1]}`, 0.5);
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Array.from(v, (x) => x / n);
}

export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function centroid(vs: number[][]): number[] {
  if (!vs.length) return [];
  const c = new Array(vs[0].length).fill(0);
  for (const v of vs) for (let i = 0; i < v.length; i++) c[i] += v[i] / vs.length;
  return c;
}

// ---------- providers ----------
type Extractor = (texts: string[], opts: object) => Promise<{ tolist(): number[][] }>;
let extractorPromise: Promise<Extractor> | null = null;
let minilmFailed = false;
const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

function loadMiniLM(): Promise<Extractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const mod = await import(/* @vite-ignore */ TRANSFORMERS_CDN);
      return (await mod.pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" })) as Extractor;
    })();
    extractorPromise.catch(() => {
      minilmFailed = true;
      extractorPromise = null;
    });
  }
  return extractorPromise;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(`timed out after ${ms / 1000}s`)), ms);
    p.then((v) => { clearTimeout(id); resolve(v); }, (e) => { clearTimeout(id); reject(e); });
  });
}

const cache = new Map<string, number[]>();
const ENDPOINT = (import.meta.env?.VITE_EMBEDDINGS_URL as string | undefined)?.trim();

export type ProviderPref = "auto" | "offline";
let pref: ProviderPref = "auto";
export function setProviderPreference(p: ProviderPref) { pref = p; }
export function getProviderPreference() { return pref; }

/** Embed texts with the best available provider. Never throws. */
export async function embed(texts: string[], timeoutMs = 20000): Promise<EmbedResult> {
  const t0 = performance.now();
  const notes: string[] = [];
  if (pref === "auto" && ENDPOINT) {
    try {
      const res = await withTimeout(fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts }) }), timeoutMs);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { embeddings: number[][] };
      if (!Array.isArray(json.embeddings) || json.embeddings.length !== texts.length) throw new Error("bad response shape");
      return { provider: "endpoint", vectors: json.embeddings, ms: performance.now() - t0 };
    } catch (e) {
      notes.push(`Embeddings API unavailable (${(e as Error).message}).`);
    }
  }
  if (pref === "auto" && !minilmFailed && typeof window !== "undefined") {
    try {
      const missing = texts.filter((t) => !cache.has(`m:${t}`));
      if (missing.length) {
        const ex = await withTimeout(loadMiniLM(), timeoutMs);
        const out = await withTimeout(ex(missing, { pooling: "mean", normalize: true }), timeoutMs);
        out.tolist().forEach((v, i) => cache.set(`m:${missing[i]}`, v));
      }
      return { provider: "minilm", vectors: texts.map((t) => cache.get(`m:${t}`)!), ms: performance.now() - t0, note: notes.join(" ") || undefined };
    } catch (e) {
      notes.push(`In-browser model unavailable (${(e as Error).message}).`);
    }
  }
  return { provider: "offline", vectors: texts.map(offlineEmbed), ms: performance.now() - t0, note: notes.join(" ") || undefined };
}

/** Warm the in-browser model in the background (no-op if it fails). */
export function prewarm() {
  if (pref === "auto" && !ENDPOINT && !minilmFailed && typeof window !== "undefined") loadMiniLM().catch(() => {});
}
