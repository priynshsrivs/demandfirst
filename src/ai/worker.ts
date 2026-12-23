/// <reference lib="webworker" />
// Runs the language model off the main thread. Everything it loads is served
// from this site; no text ever leaves the device.
import * as ort from "onnxruntime-web/wasm";
import { attributeTokens, extractAttributes } from "./attributes.ts";
import { averageLinkage, cut, idx } from "./cluster.ts";
import { DIM, MiniLM, normalise } from "./minilm.ts";
import { CLUSTER_THRESHOLD, jaccard, productAgreement, WEIGHTS } from "./scoring.ts";

export interface LabCluster {
  ids: number[];
  product: string | null;
  example: number;
}
export type Request =
  | { id: number; op: "load"; base: string }
  | { id: number; op: "embed"; texts: string[] }
  | { id: number; op: "nearest"; vec: Float32Array; k: number }
  | { id: number; op: "lab"; threshold?: number };
export type Reply =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string }
  | { progress: { loaded: number; total: number } };

const post = (m: Reply) => self.postMessage(m);
let base = "./";
let model: Promise<MiniLM> | null = null;
let corpus: Promise<{ texts: string[]; limits: number[]; vecs: Float32Array[] }> | null = null;

/** Known sizes keep the progress honest without Content-Length, and catch a cut-off download. */
const SIZES = {
  "model/minilm-l6-v2-q8.onnx": 22_972_370,
  "model/vocab.txt": 231_508,
  "ort/ort-wasm-simd-threaded.wasm": 14_848_852,
};
const TOTAL = Object.values(SIZES).reduce((a, b) => a + b);
let loaded = 0;

/** The model is kept on the device after the first download, so later visits work offline. */
async function kept(path: keyof typeof SIZES): Promise<Uint8Array> {
  const cache = await self.caches?.open("df-model-1").catch(() => null),
    url = base + path;
  const hit = await cache?.match(url);
  if (hit) {
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (bytes.length === SIZES[path]) {
      loaded += bytes.length;
      post({ progress: { loaded, total: TOTAL } });
      return bytes;
    }
  }
  const bytes = await grab(path);
  if (bytes.length !== SIZES[path]) throw new Error(`${path}: expected ${SIZES[path]} bytes, got ${bytes.length}`);
  await cache?.put(url, new Response(bytes.slice())).catch(() => {
    /* no room: it is downloaded again next time */
  });
  return bytes;
}

async function grab(path: string): Promise<Uint8Array> {
  const res = await fetch(base + path);
  if (!res.ok || !res.body) throw new Error(`${path}: ${res.status}`);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    loaded += value.length;
    post({ progress: { loaded: Math.min(loaded, TOTAL), total: TOTAL } });
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

async function loadModel() {
  const [onnx, vocab, wasm] = await Promise.all([
    kept("model/minilm-l6-v2-q8.onnx"),
    kept("model/vocab.txt"),
    kept("ort/ort-wasm-simd-threaded.wasm"),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = wasm.buffer as ArrayBuffer;
  const session = await ort.InferenceSession.create(onnx, { executionProviders: ["wasm"] });
  const m = new MiniLM(session, ort.Tensor as never, new TextDecoder().decode(vocab));
  await m.embed("warm up");
  return m;
}

function loadCorpus() {
  return (corpus ??= (async () => {
    const [{ default: c }, buf] = await Promise.all([import("../data/corpus.json"), grab("data/corpus-vectors.i8")]);
    const q = new Int8Array(buf.buffer);
    const rows = c.rows as unknown as [number, string, number][];
    return {
      texts: rows.map((r) => r[1]),
      limits: rows.map((r) => r[2]),
      vecs: rows.map((_, i) => normalise(Float32Array.from(q.subarray(i * DIM, (i + 1) * DIM)))),
    };
  })());
}

const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < DIM; i++) s += a[i] * b[i];
  return s;
};

/** Cluster every demand from scratch, ignoring which pool it sits in. */
async function lab(threshold = CLUSTER_THRESHOLD) {
  const { texts, limits, vecs } = await loadCorpus();
  const t0 = performance.now();
  const n = texts.length,
    attrs = texts.map((t, i) => extractAttributes(t, limits[i] || null)),
    tokens = attrs.map((a) => new Set(attributeTokens(a)));
  const sim = new Float32Array((n * (n - 1)) / 2);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      sim[idx(n, i, j)] =
        WEIGHTS.cos * dot(vecs[i], vecs[j]) +
        (WEIGHTS.attr ? WEIGHTS.attr * jaccard(tokens[i], tokens[j]) : 0) +
        WEIGHTS.product * productAgreement(attrs[i], attrs[j]);
  const label = cut(n, averageLinkage(n, sim), threshold);
  const groups = new Map<number, number[]>();
  label.forEach((l, i) => {
    const g = groups.get(l);
    if (g) g.push(i);
    else groups.set(l, [i]);
  });
  const clusters: LabCluster[] = [...groups.values()]
    .sort((a, b) => b.length - a.length)
    .map((ids) => {
      const seen = new Map<string, number>();
      for (const i of ids) {
        const p = attrs[i].product;
        if (p) seen.set(p, (seen.get(p) ?? 0) + 1);
      }
      // the most typical member: highest average similarity to the rest
      let example = ids[0],
        best = -Infinity;
      for (const i of ids.slice(0, 60)) {
        let s = 0;
        for (const j of ids.slice(0, 60)) if (i !== j) s += sim[idx(n, i, j)];
        if (s > best) {
          best = s;
          example = i;
        }
      }
      return { ids, product: [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, example };
    });
  return { clusters, total: n, ms: performance.now() - t0, threshold };
}

async function run(m: Request): Promise<unknown> {
  switch (m.op) {
    case "load":
      base = m.base;
      loaded = 0;
      model ??= loadModel();
      await model;
      return true;
    case "embed": {
      const net = await (model ?? Promise.reject(new Error("Model not loaded")));
      const t0 = performance.now(),
        out: Float32Array[] = [];
      for (const t of m.texts) out.push(await net.embed(t));
      return { vecs: out, ms: performance.now() - t0 };
    }
    case "nearest": {
      const { vecs } = await loadCorpus();
      return vecs
        .map((v, i) => ({ i, sim: dot(v, m.vec) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, m.k);
    }
    case "lab":
      return lab(m.threshold);
  }
}
self.onmessage = (e: MessageEvent<Request>) => {
  const { id } = e.data;
  run(e.data).then(
    (value) => post({ id, ok: true, value }),
    (err: unknown) => {
      if (e.data.op === "load") model = null;
      post({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
    },
  );
};
