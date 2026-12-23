// Measures the matcher on the labelled synthetic set.
//   node scripts/evaluate.ts --tune   pick weights and thresholds on the tuning half, write tuning.json
//   node scripts/evaluate.ts          report on the held-out half, write evaluation.json and docs/EVALUATION.md
import { readFileSync, writeFileSync } from "node:fs";
import { detectProduct, extractAttributes } from "../src/ai/attributes.ts";
import { averageLinkage, cut, idx } from "../src/ai/cluster.ts";
import { attributeTokens } from "../src/ai/attributes.ts";
import seedProfiles from "../src/ai/profiles.json" with { type: "json" };
import {
  buildProfile,
  jaccard,
  productAgreement,
  scorePools,
  type DemandVec,
  type PoolProfile,
  type Weights,
} from "../src/ai/scoring.ts";
import { embedAll } from "./lib/embed-node.ts";

const TUNE = process.argv.includes("--tune");
const POOL_OF: Record<string, string> = {
  hoodie: "vit-hoodie",
  bottle: "campus-bottles",
  notebook: "bulk-notebooks",
  keyboard: "lab-keyboards",
};
// The keyword baseline is not a straw man: it is the same product reader the hybrid
// uses (synonyms, typo tolerance, head-noun rule), without any embedding.
const PRODUCT_POOL = POOL_OF;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Item {
  label: string;
  style: string;
  text: string;
  pool: string | null;
  vec: Float32Array;
  tokens: string[];
  product: string | null;
  refused: string[];
  split: "tune" | "test";
}
const rows = readFileSync("data/eval-demands.tsv", "utf8")
  .split(/\r?\n/)
  .filter((l) => l && !l.startsWith("#"))
  .map((l) => l.split("\t"));
const corpus = JSON.parse(readFileSync("src/data/corpus.json", "utf8")) as {
  pools: string[];
  rows: [number, string, number, number, number, number][];
};
const [evalVecs, corpusVecs] = await Promise.all([embedAll(rows.map((r) => r[2])), Promise.resolve()]).then(
  async ([a]) => [a, await embedAll(corpus.rows.map((r) => r[1]))],
);

// Split inside every label+style group so both halves have the same mix.
const items: Item[] = [];
const groups = new Map<string, number[]>();
rows.forEach((r, i) => {
  const k = `${r[0]}/${r[1]}`;
  groups.set(k, [...(groups.get(k) ?? []), i]);
});
const splitOf: ("tune" | "test")[] = [];
const r0 = rng(20261223);
let carry = 0;
for (const ids of groups.values()) {
  const s = [...ids].sort(() => r0() - 0.5);
  s.forEach((i) => {
    splitOf[i] = carry++ % 2 ? "tune" : "test";
  });
}
rows.forEach(([label, style, text], i) => {
  const a = extractAttributes(text);
  items.push({
    label,
    style,
    text,
    pool: POOL_OF[label] ?? null,
    vec: evalVecs[i],
    tokens: attributeTokens(a),
    product: a.product,
    refused: a.refused,
    split: splitOf[i],
  });
});

const members: DemandVec[] = corpus.rows.map((r, i) => ({
  id: String(i),
  text: r[1],
  attrs: extractAttributes(r[1], r[2] || null),
  vec: corpusVecs[i],
}));
const profiles = corpus.pools.map((id, k) =>
  buildProfile(
    id,
    members.filter((_, i) => corpus.rows[i][0] === k),
  ),
);

// ---------- routing: which open pool, or none? ----------
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0,
    n = 0;
  for (let i = 0; i < a.length; i++) {
    s += a[i] * b[i];
    n += b[i] * b[i];
  }
  return s / Math.sqrt(n);
};
const parts = new Map(
  items.map((it) => [
    it,
    profiles.map((p) => ({
      pool: p.poolId,
      cos: dot(it.vec, p.centroid),
      attr: it.tokens.length ? it.tokens.filter((t) => t in p.tokens).length / it.tokens.length : 0,
      product: productAgreement(it, p),
    })),
  ]),
);
const route = (it: Item, w: Weights, t: number) => {
  let best: string | null = null,
    bs = -Infinity;
  for (const p of parts.get(it)!) {
    const s = w.cos * p.cos + w.attr * p.attr + w.product * p.product;
    if (s > bs) {
      bs = s;
      best = p.pool;
    }
  }
  return bs >= t ? best : null;
};
const keywordRoute = (it: Item) => {
  const p = detectProduct(it.text);
  return p ? (PRODUCT_POOL[p] ?? null) : null;
};

interface PRF {
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  fn: number;
}
function prf(pred: (string | null)[], truth: (string | null)[]): PRF {
  let tp = 0,
    fp = 0,
    fn = 0;
  pred.forEach((p, i) => {
    if (p && p === truth[i]) tp++;
    else {
      if (p) fp++;
      if (truth[i]) fn++;
    }
  });
  const precision = tp + fp ? tp / (tp + fp) : 0,
    recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    precision,
    recall,
    f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    tp,
    fp,
    fn,
  };
}

// ---------- clustering from scratch ----------
const truthCluster = (xs: Item[]) => {
  let solo = 1000;
  const m = new Map<string, number>();
  return xs.map((x) => (x.label === "none" ? solo++ : (m.get(x.label) ?? (m.set(x.label, m.size), m.size - 1))));
};
function pairMetrics(pred: ArrayLike<number>, truth: number[]) {
  let tp = 0,
    fp = 0,
    fn = 0,
    tn = 0;
  for (let i = 0; i < truth.length; i++)
    for (let j = i + 1; j < truth.length; j++) {
      const p = pred[i] === pred[j],
        t = truth[i] === truth[j];
      if (p && t) tp++;
      else if (p) fp++;
      else if (t) fn++;
      else tn++;
    }
  const precision = tp + fp ? tp / (tp + fp) : 0,
    recall = tp + fn ? tp / (tp + fn) : 0,
    n = tp + fp + fn + tn;
  const exp = ((tp + fp) * (tp + fn)) / n,
    max = (tp + fp + tp + fn) / 2;
  return {
    precision,
    recall,
    f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    ari: max === exp ? 0 : (tp - exp) / (max - exp),
  };
}
const pairCache = new Map<string, { cos: Float32Array; attr: Float32Array; prod: Float32Array }>();
function pairs(xs: Item[]) {
  const key = xs[0].split + xs.length;
  let c = pairCache.get(key);
  if (!c) {
    const n = xs.length,
      m = (n * (n - 1)) / 2;
    c = { cos: new Float32Array(m), attr: new Float32Array(m), prod: new Float32Array(m) };
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const k = idx(n, i, j);
        c.cos[k] = dot(xs[i].vec, xs[j].vec);
        c.attr[k] = jaccard(xs[i].tokens, xs[j].tokens);
        c.prod[k] = productAgreement(xs[i], xs[j]);
      }
    pairCache.set(key, c);
  }
  return c;
}
function tree(xs: Item[], w: Weights) {
  const c = pairs(xs),
    s = new Float32Array(c.cos.length);
  for (let k = 0; k < s.length; k++) s[k] = w.cos * c.cos[k] + w.attr * c.attr[k] + w.product * c.prod[k];
  return averageLinkage(xs.length, s);
}
const keywordClusters = (xs: Item[]) => {
  let solo = 1000;
  const m = new Map<string, number>();
  return xs.map((x) => {
    const p = detectProduct(x.text);
    if (!p) return solo++;
    if (!m.has(p)) m.set(p, m.size);
    return m.get(p)!;
  });
};

const tuneSet = items.filter((i) => i.split === "tune"),
  testSet = items.filter((i) => i.split === "test");
const range = (a: number, b: number, s: number) =>
  Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => Math.round((a + i * s) * 100) / 100);
function bestThresholds(xs: Item[], w: Weights) {
  const truth = xs.map((x) => x.pool),
    tc = truthCluster(xs),
    merges = tree(xs, w);
  let m = { t: 0, f1: -1 },
    c = { t: 0, f1: -1 };
  // take the middle of the best plateau, so the choice does not sit on an edge
  const mid = (score: (t: number) => number) => {
    const ts = range(0.1, 0.9, 0.01),
      v = ts.map(score),
      top = Math.max(...v),
      on = ts.filter((_, i) => v[i] >= top - 1e-9);
    return { t: on[Math.floor(on.length / 2)], f1: top };
  };
  m = mid(
    (t) =>
      prf(
        xs.map((x) => route(x, w, t)),
        truth,
      ).f1,
  );
  c = mid((t) => pairMetrics(cut(xs.length, merges, t), tc).f1);
  return { m, c };
}

if (TUNE) {
  const grid: Weights[] = [];
  for (const cos of range(0.5, 0.95, 0.05))
    for (const attr of range(0, 0.3, 0.05)) {
      const product = Math.round((1 - cos - attr) * 100) / 100;
      if (product >= 0 && product <= 0.4) grid.push({ cos, attr, product });
    }
  const scored = grid
    .map((w) => ({ w, ...bestThresholds(tuneSet, w) }))
    .map((r) => ({ ...r, s: (r.m.f1 + r.c.f1) / 2 }))
    .sort((a, b) => b.s - a.s || b.w.cos - a.w.cos);
  console.log("top settings on the tuning half");
  for (const r of scored.slice(0, 6)) console.log(JSON.stringify(r.w), "match", r.m, "cluster", r.c, r.s.toFixed(3));
  const only = bestThresholds(tuneSet, { cos: 1, attr: 0, product: 0 }),
    b = scored[0];
  console.log("embedding only", only);
  writeFileSync(
    "src/ai/tuning.json",
    JSON.stringify(
      {
        note: "Written by scripts/evaluate.ts --tune from the tuning half only. Do not edit by hand.",
        weights: b.w,
        match: b.m.t,
        cluster: b.c.t,
        embeddingOnly: { match: only.m.t, cluster: only.c.t },
      },
      null,
      2,
    ) + "\n",
  );
  const err = tuneSet.filter((x) => route(x, b.w, b.m.t) !== x.pool);
  console.log("tuning-half routing errors:");
  for (const x of err) console.log(`  [${x.style}] ${x.label} -> ${route(x, b.w, b.m.t)} | ${x.text}`);
} else {
  const T = JSON.parse(readFileSync("src/ai/tuning.json", "utf8"));
  const methods = {
    keyword: { route: keywordRoute, clusters: keywordClusters },
    embedding: {
      route: (x: Item) => route(x, { cos: 1, attr: 0, product: 0 }, T.embeddingOnly.match),
      clusters: (xs: Item[]) => cut(xs.length, tree(xs, { cos: 1, attr: 0, product: 0 }), T.embeddingOnly.cluster),
    },
    hybrid: {
      route: (x: Item) => route(x, T.weights, T.match),
      clusters: (xs: Item[]) => cut(xs.length, tree(xs, T.weights), T.cluster),
    },
  };
  const truth = testSet.map((x) => x.pool),
    tc = truthCluster(testSet);
  const ci = (vals: number[]) => {
    const s = vals.filter(Number.isFinite).sort((a, b) => a - b);
    return [s[Math.floor(0.025 * s.length)], s[Math.floor(0.975 * s.length)]];
  };
  const r1 = rng(7),
    draws = Array.from({ length: 2000 }, () => testSet.map(() => Math.floor(r1() * testSet.length)));
  const preds = Object.fromEntries(Object.entries(methods).map(([k, m]) => [k, testSet.map(m.route)]));
  const boot = Object.fromEntries(
    Object.keys(methods).map((k) => [
      k,
      draws.map(
        (d) =>
          prf(
            d.map((i) => preds[k][i]),
            d.map((i) => truth[i]),
          ).f1,
      ),
    ]),
  );
  const STYLES = ["plain", "sizes", "typo", "hinglish", "indirect", "nearmiss", "noise"];
  // The demo's own messages, through the app's own scorer. The pools were built from these, so this only checks that nothing is broken.
  const own = members.map((m, i) => {
    const top = scorePools(m, seedProfiles as unknown as PoolProfile[])[0];
    return { truth: corpus.pools[corpus.rows[i][0]] ?? null, got: top.score >= T.match ? top.poolId : null };
  });
  const out = {
    note: "Synthetic, labelled demands. Weights and thresholds were chosen on the tuning half; every figure here is from the held-out half.",
    generatedBy: "scripts/evaluate.ts",
    total: items.length,
    tune: tuneSet.length,
    test: testSet.length,
    testWithPool: truth.filter(Boolean).length,
    tuning: { weights: T.weights, match: T.match, cluster: T.cluster },
    methods: Object.fromEntries(
      Object.entries(methods).map(([k, m]) => {
        const p = prf(preds[k], truth),
          c = pairMetrics(m.clusters(testSet), tc);
        return [
          k,
          {
            routing: { ...p, f1ci: ci(boot[k]) },
            clustering: c,
            byStyle: Object.fromEntries(
              STYLES.map((s) => {
                const ix = testSet.map((x, i) => (x.style === s ? i : -1)).filter((i) => i >= 0);
                return [s, { n: ix.length, correct: ix.filter((i) => preds[k][i] === truth[i]).length }];
              }),
            ),
          },
        ];
      }),
    ),
    hybridMinusKeyword: ci(boot.hybrid.map((v, i) => v - boot.keyword[i])),
    hybridMinusEmbedding: ci(boot.hybrid.map((v, i) => v - boot.embedding[i])),
    demoMessages: {
      total: own.length,
      right: own.filter((o) => o.got === o.truth).length,
      missed: own.filter((o) => o.truth && !o.got).length,
      wrongPool: own.filter((o) => o.got && o.got !== o.truth).length,
    },
    hybridErrors: testSet
      .map((x, i) => ({ text: x.text, style: x.style, expected: truth[i], got: preds.hybrid[i] }))
      .filter((e) => e.expected !== e.got),
  };
  writeFileSync("src/data/evaluation.json", JSON.stringify(out, null, 1) + "\n");
  writeFileSync("docs/EVALUATION.md", report(out));
  const f = (n: number) => n.toFixed(3);
  for (const [k, m] of Object.entries(out.methods))
    console.log(
      k.padEnd(10),
      "routing P",
      f(m.routing.precision),
      "R",
      f(m.routing.recall),
      "F1",
      f(m.routing.f1),
      m.routing.f1ci.map(f).join("-"),
      "| pairs P",
      f(m.clustering.precision),
      "R",
      f(m.clustering.recall),
      "F1",
      f(m.clustering.f1),
      "ARI",
      f(m.clustering.ari),
      "|",
      Object.entries(m.byStyle)
        .map(([s, v]) => `${s} ${v.correct}/${v.n}`)
        .join(" "),
    );
  console.log(
    "hybrid-keyword F1 95%",
    out.hybridMinusKeyword.map(f).join(" to "),
    "| hybrid-embedding",
    out.hybridMinusEmbedding.map(f).join(" to "),
  );
  console.log("held-out hybrid errors", out.hybridErrors.length);
}

/** The write-up. Every number comes from the run above, so the page cannot drift from the code. */
function landed(d: { total: number; right: number; missed: number; wrongPool: number }) {
  if (d.right === d.total) return ", and every one lands where it should";
  return `: ${d.right.toLocaleString("en-IN")} land where they should, ${d.missed} without a pool and ${d.wrongPool} in a wrong one`;
}
function report(o: any) {
  const n = (x: number) => x.toFixed(2),
    span = (c: number[]) => `${n(c[0])} to ${n(c[1])}`,
    sign = (x: number) => (x < 0 ? "-" : "+") + Math.abs(x).toFixed(3);
  const NAME: Record<string, string> = {
    keyword: "Keywords only",
    embedding: "Meaning only",
    hybrid: "Both, as the app uses them",
  };
  const STYLE: Record<string, string> = {
    plain: "Plain English",
    sizes: "Mixed sizes and prices",
    typo: "Typos",
    hinglish: "Hinglish",
    indirect: "Indirect wishes",
    nearmiss: "Near misses",
    noise: "Not a demand",
  };
  const POOL: Record<string, string> = {
    "vit-hoodie": "hoodies",
    "campus-bottles": "bottles",
    "bulk-notebooks": "notebooks",
    "lab-keyboards": "keyboards",
  };
  const m = Object.entries(o.methods) as [string, any][],
    h = o.methods.hybrid;
  const table = (head: string[], rows: string[][], cell = "---:") =>
    [
      `| ${head.join(" | ")} |`,
      `| ${head.map((_, i) => (i ? cell : "---")).join(" | ")} |`,
      ...rows.map((r) => `| ${r.join(" | ")} |`),
    ].join("\n");
  return `# Is the AI really needed? What we measured

<!-- Written by scripts/evaluate.ts. Run \`node scripts/evaluate.ts\` to repeat it; do not edit by hand. -->

**Short answer.** On ${o.test} messages the system had never seen, using meaning and product words together scored highest: F1 ${n(h.routing.f1)}, against ${n(o.methods.keyword.routing.f1)} for keywords and ${n(o.methods.embedding.routing.f1)} for meaning alone. The lead over meaning alone is clear. The lead over keywords is **not** statistically certain on a set this small.

## The test set

- ${o.total} short demands in [data/eval-demands.tsv](../data/eval-demands.tsv), written and labelled for this test. They are **synthetic, and come from the same team that built the matcher**. Real students will write things we did not think of.
- They cover typos, Hinglish, mixed sizes, indirect wishes ("something warm with a hood"), near misses (a t-shirt is not a hoodie, a lunchbox is not a flask) and noise.
- Half (${o.tune}) chose the weights and thresholds. The other half (${o.test}) was kept back, and every figure below comes from it. Both halves have the same mix of products and styles.
- ${o.testWithPool} of the ${o.test} belong in one of the four open pools. The rest belong in none, and sending one of those to a pool is an error.

## The three methods

1. **${NAME.keyword}.** Synonyms, typo tolerance and a rule for which noun is the product. It is the same product reader the app uses, not a weak stand-in.
2. **${NAME.embedding}.** all-MiniLM-L6-v2 turns each message into 384 numbers; the nearest pool wins if it is close enough.
3. **${NAME.hybrid}.** ${o.tuning.weights.cos} × meaning + ${o.tuning.weights.product} × same product (minus if it is a different one) + ${o.tuning.weights.attr} × shared details. A message joins a pool at ${o.tuning.match} or more.

## Sending a message to the right pool

${table(
  ["Method", "Precision", "Recall", "F1", "95% range of F1", "Right pool", "Wrong pool", "Missed"],
  m.map(([k, v]) => [
    NAME[k],
    n(v.routing.precision),
    n(v.routing.recall),
    n(v.routing.f1),
    span(v.routing.f1ci),
    `${v.routing.tp} of ${o.testWithPool}`,
    String(v.routing.fp),
    String(v.routing.fn),
  ]),
)}

A message sent to the wrong pool counts twice, as one wrong and one missed. The ranges come from 2,000 bootstrap resamples. On the same resamples, the combined method minus keywords is **${sign(o.hybridMinusKeyword[0])} to ${sign(o.hybridMinusKeyword[1])}**, which includes zero. Minus meaning alone it is ${sign(o.hybridMinusEmbedding[0])} to ${sign(o.hybridMinusEmbedding[1])}.

Keywords have the best precision. If a wrong match cost far more than a missed one, keywords alone would be the better choice.

## Grouping from nothing

Here the pools are forgotten and each method groups the ${o.test} messages by itself. Every pair of messages is checked: should these two be together, and are they? ARI is the adjusted Rand index, where 0 is chance and 1 is perfect.

${table(
  ["Method", "Pair precision", "Pair recall", "Pair F1", "ARI"],
  m.map(([k, v]) => [
    NAME[k],
    n(v.clustering.precision),
    n(v.clustering.recall),
    n(v.clustering.f1),
    n(v.clustering.ari),
  ]),
)}

## Where each method wins

${table(
  ["Kind of message", "Messages", ...m.map(([k]) => NAME[k])],
  Object.keys(STYLE).map((s) => [
    STYLE[s],
    String(h.byStyle[s].n),
    ...m.map(([, v]) => {
      const top = Math.max(...m.map(([, x]) => x.byStyle[s].correct));
      return v.byStyle[s].correct === top ? `**${v.byStyle[s].correct}**` : String(v.byStyle[s].correct);
    }),
  ]),
)}

Keywords win on typos, because we listed the common ones, and on near misses. Meaning wins on indirect wishes, which often name no product.

## Every mistake the app's method made

${table(
  ["Message", "Belongs in", "Was sent to"],
  o.hybridErrors.map((e: any) => [e.text.replace(/\|/g, "/"), POOL[e.expected] ?? "no pool", POOL[e.got] ?? "no pool"]),
  "---",
)}

We did not tune the system to fix these. Reading rules added later, for refusals such as "not a hoodie", plurals, sizes, colours and accessories, moved none of the scores above at the two decimals shown.

## A check on the demo data

All ${o.demoMessages.total.toLocaleString("en-IN")} messages in the demo go through the same matcher${landed(o.demoMessages)}. This is **not** evidence of quality. The messages were generated from templates and the pools were built from them. It only shows that nothing is broken.

## What this does not show

- How it does on real messages. The first thing a pilot must do is collect some and label them.
- Products outside the lists. The product reader knows a fixed catalogue; for anything else only meaning is left, which is the weaker method.
- Other languages. The model was trained mostly on English. Hinglish in Latin letters works here because our lists carry it, and Hindi in Devanagari has not been tested.
- Scale. Four pools are easy to tell apart. Four hundred would not be.
`;
}
