// Average-linkage agglomerative clustering with the nearest-neighbour-chain
// algorithm: O(n²) time instead of the textbook O(n³), so ~1,700 demands cluster
// in the browser. Average linkage is reducible, so the result is the same tree.

export interface Merge {
  a: number;
  b: number;
  sim: number;
  size: number;
}

/**
 * @param n number of items
 * @param sim condensed similarity matrix, row-major upper triangle (see idx)
 */
export function averageLinkage(n: number, sim: Float32Array): Merge[] {
  const S = sim.slice();
  const size = new Int32Array(n).fill(1);
  const active = new Uint8Array(n).fill(1);
  const node = Int32Array.from({ length: n }, (_, i) => i);
  const merges: Merge[] = [];
  const chain: number[] = [];
  let next = n;
  while (merges.length < n - 1) {
    if (!chain.length) chain.push(active.indexOf(1));
    for (;;) {
      const i = chain[chain.length - 1];
      const prev = chain.length > 1 ? chain[chain.length - 2] : -1;
      let best = prev,
        bs = prev >= 0 ? S[idx(n, i, prev)] : -Infinity;
      for (let j = 0; j < n; j++) {
        if (j === i || !active[j]) continue;
        const s = S[idx(n, i, j)];
        if (s > bs) {
          bs = s;
          best = j;
        }
      }
      if (best === prev) {
        chain.length -= 2;
        const keep = Math.min(i, prev),
          drop = Math.max(i, prev);
        merges.push({ a: node[keep], b: node[drop], sim: bs, size: size[keep] + size[drop] });
        for (let k = 0; k < n; k++) {
          if (!active[k] || k === keep || k === drop) continue;
          S[idx(n, keep, k)] =
            (size[keep] * S[idx(n, keep, k)] + size[drop] * S[idx(n, drop, k)]) / (size[keep] + size[drop]);
        }
        size[keep] += size[drop];
        active[drop] = 0;
        node[keep] = next++;
        break;
      }
      chain.push(best);
    }
  }
  return merges;
}

/** Position of pair (i, j) in the condensed matrix. */
export function idx(n: number, i: number, j: number) {
  return i < j ? i * n - (i * (i + 1)) / 2 + (j - i - 1) : j * n - (j * (j + 1)) / 2 + (i - j - 1);
}

/** Flat clusters: apply every merge at or above the threshold. */
export function cut(n: number, merges: Merge[], threshold: number): Int32Array {
  const parent = Int32Array.from({ length: n * 2 }, (_, i) => i);
  const find = (x: number) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  // NN-chain emits merges out of order, but a child always precedes its parent.
  merges.forEach((m, k) => {
    const id = n + k;
    if (m.sim >= threshold) {
      parent[find(m.a)] = id;
      parent[find(m.b)] = id;
    } else parent[id] = id;
  });
  const label = new Map<number, number>();
  return Int32Array.from({ length: n }, (_, i) => {
    const r = find(i);
    if (!label.has(r)) label.set(r, label.size);
    return label.get(r)!;
  });
}
