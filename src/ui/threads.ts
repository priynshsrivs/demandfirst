// A deal is done: buttons and bits of thread fly up from both sides, because something is going to be sewn.
// Two seconds, drawn over the page without touching it, then gone.
import { still } from "@/lib/motion";

const LIFE = 2000;
let busy = false;

export function cheer() {
  if (busy || still()) return;
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  if (!g) return;
  busy = true;
  c.className = "threads";
  c.ariaHidden = "true";
  const w = innerWidth,
    h = innerHeight,
    dpr = Math.min(devicePixelRatio, 2);
  c.width = w * dpr;
  c.height = h * dpr;
  g.scale(dpr, dpr);
  g.lineCap = "round";
  document.body.append(c);

  const css = getComputedStyle(document.documentElement),
    colours = ["--accent", "--ink", "--accent", "--edge"].map((n) => css.getPropertyValue(n));
  const between = (a: number, b: number) => a + Math.random() * (b - a);
  const all = Array.from({ length: w < 700 ? 48 : 90 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      x: side < 0 ? -10 : w + 10,
      y: h * between(0.72, 0.92),
      dx: -side * between(0.12, 0.62) * Math.max(w, 620),
      dy: -between(0.75, 1.55) * h,
      size: i % 5 < 2 ? between(22, 44) : between(7, 13),
      thread: i % 5 < 2,
      turn: between(0, 6.3),
      spin: between(-7, 7),
      colour: colours[(i >> 1) % 4],
    };
  });
  const draw = (t: number) => {
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.min(1, (1 - t) * 4);
    const s = (t * LIFE) / 1000;
    for (const p of all) {
      const drag = (1 - Math.exp(-1.3 * s)) / 1.3;
      g.save();
      g.translate(p.x + p.dx * drag, p.y + p.dy * drag + 0.62 * h * s * s);
      g.rotate(p.turn + p.spin * s * 0.4);
      g.beginPath();
      if (p.thread) {
        for (let k = -6; k <= 6; k++) g.lineTo((k / 12) * p.size, Math.sin(k * 0.7 + p.turn + s * 8) * p.size * 0.14);
        g.strokeStyle = p.colour;
        g.lineWidth = 2.5;
        g.stroke();
      } else {
        // a button with four holes, turning over as it flies
        g.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(p.turn + p.spin * s)));
        g.arc(0, 0, p.size, 0, 7);
        for (const [x, y] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          g.moveTo((x * 0.27 + 0.13) * p.size, y * 0.27 * p.size);
          g.arc(x * 0.27 * p.size, y * 0.27 * p.size, 0.13 * p.size, 0, 7, true);
        }
        g.fillStyle = p.colour;
        g.fill("evenodd");
      }
      g.restore();
    }
  };
  let start = 0;
  const step = (now: number) => {
    start ||= now;
    const t = (now - start) / LIFE;
    if (t < 1) {
      draw(t);
      requestAnimationFrame(step);
    } else {
      c.remove();
      busy = false;
    }
  };
  requestAnimationFrame(step);
}
