// Turns the CC BY 4.0 India map (@svg-maps/india, based on MapSVG) into one small
// file: lines simplified, numbers rounded. Run: node scripts/build-india.ts
import { writeFileSync } from "node:fs";
import india from "@svg-maps/india";

type P = [number, number];
const TOLERANCE = 0.8;

/** The source uses only m, l, L and z. Extra pairs after an m are relative lines too. */
function rings(path: string): P[][] {
  const out: P[][] = [];
  let at: P = [0, 0],
    ring: P[] = [];
  for (const [, cmd, args] of path.matchAll(/([a-df-zA-DF-Z])([^a-df-zA-DF-Z]*)/g)) {
    const n = (args.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    if (cmd === "z") {
      at = ring[0];
      continue;
    }
    if (cmd === "m") out.push((ring = []));
    else if (cmd !== "l" && cmd !== "L") throw new Error(`Unexpected path command ${cmd}`);
    for (let i = 0; i + 1 < n.length; i += 2) {
      at = cmd === "L" ? [n[i], n[i + 1]] : [at[0] + n[i], at[1] + n[i + 1]];
      ring.push(at);
    }
  }
  return out;
}
function simplify(p: P[]): P[] {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)!],
    len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0,
    d = 0;
  p.forEach((q, i) => {
    const e = len
      ? Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / len
      : Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (e > d) {
      d = e;
      far = i;
    }
  });
  return d > TOLERANCE ? [...simplify(p.slice(0, far + 1)).slice(0, -1), ...simplify(p.slice(far))] : [a, b];
}
const area = (p: P[]) =>
  Math.abs(
    p.reduce((s, q, i) => {
      const r = p[(i + 1) % p.length];
      return s + q[0] * r[1] - r[0] * q[1];
    }, 0) / 2,
  );

const states = india.locations.map((l: { name: string; path: string }) => ({
  name: l.name,
  d: rings(l.path)
    .filter((r) => area(r) > 0.8)
    .map(
      (r) =>
        `M${simplify([...r, r[0]])
          .slice(0, -1)
          .map((q) => q.map((v) => +v.toFixed(1)).join(" "))
          .join("L")}Z`,
    )
    .join(""),
}));
writeFileSync(
  "src/data/india.json",
  JSON.stringify({ credit: "MapSVG and svg-maps, CC BY 4.0, simplified", width: 612, height: 696, states }),
);
console.log(states.length, "states,", (JSON.stringify(states).length / 1024).toFixed(1), "KB");
