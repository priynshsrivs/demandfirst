// Exact t-SNE (van der Maaten & Hinton 2008), seeded, on unit vectors.
export function tsne(
  vecs: ArrayLike<number>[],
  opt: { perplexity: number; iterations: number; seed: number },
): [number, number][] {
  const n = vecs.length,
    dim = vecs[0].length;
  const D = new Float32Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let k = 0; k < dim; k++) s += vecs[i][k] * vecs[j][k];
      D[i * n + j] = D[j * n + i] = Math.max(0, 2 - 2 * s);
    }
  // conditional probabilities with a per-point bandwidth found by bisection
  const P = new Float32Array(n * n),
    target = Math.log(opt.perplexity),
    row = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let beta = 1,
      lo = 0,
      hi = Infinity;
    for (let t = 0; t < 50; t++) {
      let sum = 0,
        h = 0;
      for (let j = 0; j < n; j++) {
        row[j] = j === i ? 0 : Math.exp(-D[i * n + j] * beta);
        sum += row[j];
        h += row[j] * D[i * n + j];
      }
      const H = Math.log(sum) + (beta * h) / sum;
      if (Math.abs(H - target) < 1e-4) break;
      if (H > target) {
        lo = beta;
        beta = hi === Infinity ? beta * 2 : (beta + hi) / 2;
      } else {
        hi = beta;
        beta = (beta + lo) / 2;
      }
    }
    let sum = 0;
    for (let j = 0; j < n; j++) sum += row[j];
    for (let j = 0; j < n; j++) P[i * n + j] = row[j] / sum;
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      P[i * n + j] = P[j * n + i] = Math.max((P[i * n + j] + P[j * n + i]) / (2 * n), 1e-12);

  let seed = opt.seed;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const Y = Float64Array.from({ length: 2 * n }, () => (rnd() - 0.5) * 1e-2),
    V = new Float64Array(2 * n),
    G = new Float64Array(2 * n),
    gain = new Float64Array(2 * n).fill(1);
  const num = new Float32Array(n * n);
  for (let it = 0; it < opt.iterations; it++) {
    const ex = it < 120 ? 10 : 1,
      mom = it < 200 ? 0.5 : 0.8;
    let Z = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const a = Y[2 * i] - Y[2 * j],
          b = Y[2 * i + 1] - Y[2 * j + 1],
          v = 1 / (1 + a * a + b * b);
        num[i * n + j] = v;
        Z += 2 * v;
      }
    G.fill(0);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const v = num[i * n + j],
          m = 4 * (ex * P[i * n + j] - v / Z) * v;
        const a = m * (Y[2 * i] - Y[2 * j]),
          b = m * (Y[2 * i + 1] - Y[2 * j + 1]);
        G[2 * i] += a;
        G[2 * i + 1] += b;
        G[2 * j] -= a;
        G[2 * j + 1] -= b;
      }
    for (let k = 0; k < 2 * n; k++) {
      gain[k] = Math.max(0.01, Math.sign(G[k]) === Math.sign(V[k]) ? gain[k] * 0.8 : gain[k] + 0.2);
      V[k] = mom * V[k] - (n / 12) * gain[k] * G[k];
      Y[k] += V[k];
    }
    let mx = 0,
      my = 0;
    for (let i = 0; i < n; i++) {
      mx += Y[2 * i] / n;
      my += Y[2 * i + 1] / n;
    }
    for (let i = 0; i < n; i++) {
      Y[2 * i] -= mx;
      Y[2 * i + 1] -= my;
    }
  }
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, Y[2 * i]);
    x1 = Math.max(x1, Y[2 * i]);
    y0 = Math.min(y0, Y[2 * i + 1]);
    y1 = Math.max(y1, Y[2 * i + 1]);
  }
  return Array.from({ length: n }, (_, i) => [
    ((Y[2 * i] - x0) / (x1 - x0)) * 1000,
    ((Y[2 * i + 1] - y0) / (y1 - y0)) * 1000,
  ]);
}
