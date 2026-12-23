import { useLayoutEffect, useRef } from "react";
import marksData from "@/data/hoodie-marks.json";
import mapPoints from "@/data/map-points.json";
import storyData from "@/data/story.json";
import { allIn } from "@/data/pricing";
import { formatINR } from "@/lib/utils";
import { COSTS, Garment } from "./art";
import { PriceTag } from "./PriceTag";

// The moving half of the scroll story. One canvas draws every demand as a short
// mark, because 1,735 separately composited elements would be slower than one
// bitmap; everything else on the stage moves by transform and opacity only.
// Time runs from 0 to 6: one unit per scene, set by how far you have scrolled.

const XY = mapPoints.xy as [number, number][];
const N = XY.length,
  BUYERS = 500,
  HOODIES = 517;
const STITCH = marksData.marks as [number, number, number][];
const LIMITS = storyData.limits,
  TEXTS = storyData.texts as [number, string][];
const LEVELS = [...new Set(LIMITS)]
  .sort((a, b) => b - a)
  .map((price) => ({ price, n: LIMITS.filter((l) => l === price).length }));
const BIDS = [720, 650, 610].map((bid) => ({
  bid,
  pays: allIn(bid),
  stay: LIMITS.filter((l) => l >= allIn(bid)).length,
}));
const TOP = 806,
  BOTTOM = 612;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const drop = (k: number) => 1 - (1 - k) ** 3;
function rng(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Stage({ track }: { track: React.RefObject<HTMLOListElement | null> }) {
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    art = useRef<HTMLDivElement>(null),
    map = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null),
    plate = useRef<HTMLDivElement>(null),
    wipe = useRef<HTMLDivElement>(null),
    wiped = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null),
    count = useRef<HTMLSpanElement>(null),
    goal = useRef<HTMLSpanElement>(null);
  const ladder = useRef<HTMLDivElement>(null),
    bidLine = useRef<HTMLDivElement>(null),
    tag = useRef<HTMLDivElement>(null);

  // A layout effect, so the cleanup runs in the same step that empties the refs.
  // With useEffect one more frame could fire in between and find nothing to draw on.
  useLayoutEffect(() => {
    let gone = false;
    const el = stage.current!,
      cv = canvas.current!,
      g = cv.getContext("2d")!;
    const A = new Float32Array(N * 2),
      B = new Float32Array(N * 2),
      C = new Float32Array(BUYERS * 2),
      D = new Float32Array(BUYERS * 2);
    const len = new Float32Array(N),
      wait = new Float32Array(N),
      sway = new Float32Array(N),
      shown = new Uint8Array(N);
    let words: { x: number; y: number; s: string; i: number }[] = [];
    let sw = 0,
      sh = 0,
      small = false,
      lad = { x: 0, y: 0, w: 0, h: 0 };
    const ink = { soft: "", ink: "", accent: "", warn: "" };
    const paints = () => {
      const c = getComputedStyle(document.documentElement);
      for (const k of ["soft", "ink", "accent", "warn"] as const) ink[k] = c.getPropertyValue(`--${k}`);
    };

    function layout() {
      const box = el.getBoundingClientRect(),
        dpr = Math.min(devicePixelRatio || 1, 2);
      sw = box.width;
      sh = box.height;
      small = sw < 560;
      cv.width = Math.round(sw * dpr);
      cv.height = Math.round(sh * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.lineCap = "butt";
      const rel = (e: HTMLElement) => {
        const r = e.getBoundingClientRect();
        return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      };
      const a = rel(art.current!),
        m = rel(map.current!);
      lad = rel(ladder.current!);
      const rand = rng(7),
        row = small ? 10 : 14;

      // 1. a wall of messages: some legible, the rest set as grey lines of type
      const font = small ? 12 : 14;
      g.font = `500 ${font}px Archivo, Arial, sans-serif`;
      const taken: [number, number, number, number][] = [];
      words = [];
      const lines = Math.floor(sh / (row * 3)),
        want = small ? 15 : 46,
        order = TEXTS.map((_, i) => i).sort((p, q) => ((p * 37) % 64) - ((q * 37) % 64));
      for (let n = 0, tries = 0; n < want && tries < 900; tries++) {
        const [i, s] = TEXTS[order[words.length % order.length]],
          w = g.measureText(s).width;
        if (words.length >= order.length) break;
        const r = 1 + Math.floor(rand() * (lines - 1)),
          x = -w * 0.25 + rand() * (sw - w * 0.5),
          y = r * row * 3;
        if (taken.some((t) => Math.abs(t[1] - y) < row * 2.2 && x < t[2] + 18 && x + w > t[0] - 18)) continue;
        taken.push([x, y, x + w, 0]);
        words.push({ x, y, s, i });
        n++;
      }
      let cx = -rand() * 20,
        r = 0;
      const free: [number, number, number][] = [];
      while (r * row < sh + row) {
        const l = (small ? 5 : 8) + rand() * (small ? 11 : 20),
          y = r * row + row * 0.5;
        if (!taken.some((t) => Math.abs(t[1] - font * 0.35 - y) < row * 0.95 && cx < t[2] + 7 && cx + l > t[0] - 7))
          free.push([cx + l / 2, y, l]);
        cx += l + (small ? 6 : 8) + (rand() < 0.12 ? 26 * rand() : 0);
        if (cx > sw) {
          cx = -rand() * 24;
          r++;
        }
      }
      for (let i = free.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [free[i], free[j]] = [free[j], free[i]];
      }
      for (let i = 0; i < N; i++) {
        const f = free[i % free.length];
        A[i * 2] = f[0];
        A[i * 2 + 1] = f[1];
        len[i] = f[2];
        shown[i] = i < free.length ? 1 : 0;
        // 2. where the model puts it
        B[i * 2] = m.x + (XY[i][0] / 1000) * m.w;
        B[i * 2 + 1] = m.y + (XY[i][1] / 1000) * m.h;
        wait[i] = rand();
        sway[i] = (rand() - 0.5) * (small ? 40 : 90);
      }
      for (const w of words) {
        A[w.i * 2] = w.x + 20;
        A[w.i * 2 + 1] = w.y;
        shown[w.i] = 0;
      }
      // 3. its stitch in the hoodie
      for (let i = 0; i < BUYERS; i++) {
        const k = (i * 211) % BUYERS;
        C[i * 2] = a.x + (STITCH[k][0] / 1000) * a.w;
        C[i * 2 + 1] = a.y + (STITCH[k][1] / 1250) * a.h;
      }
      // 5. its place in the order book, at the most that buyer will pay
      const per = 50,
        dx = lad.w / per,
        seen = new Map<number, number>();
      for (let i = 0; i < BUYERS; i++) {
        const p = LIMITS[i],
          n = seen.get(p) ?? 0;
        seen.set(p, n + 1);
        D[i * 2] = lad.x + ((n % per) + 0.5) * dx;
        D[i * 2 + 1] = priceY(p) + (Math.floor(n / per) + 0.9) * (small ? 4.6 : 7);
      }
    }
    const priceY = (p: number) => lad.y + ((TOP - p) / (TOP - BOTTOM)) * lad.h;

    const mark = (x: number, y: number, half: number, deg: number) => {
      if (!deg) {
        g.moveTo(x - half, y);
        g.lineTo(x + half, y);
        return;
      }
      const c = Math.cos(deg * 0.0174533) * half,
        s = Math.sin(deg * 0.0174533) * half;
      g.moveTo(x - c, y - s);
      g.lineTo(x + c, y + s);
    };
    const stroke = (colour: string, alpha: number, width: number, path: () => void) => {
      if (alpha <= 0.01) return;
      g.globalAlpha = alpha;
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      path();
      g.stroke();
    };
    const on = (e: HTMLElement | null, v: boolean) => {
      if (e && e.dataset.on !== String(v)) e.dataset.on = String(v);
    };
    const fade = (e: HTMLElement | null, v: number) => {
      if (e) {
        const s = v.toFixed(3);
        if (e.style.opacity !== s) {
          e.style.opacity = s;
          e.style.visibility = v <= 0.004 ? "hidden" : "visible";
        }
      }
    };

    function draw(t: number) {
      g.clearRect(0, 0, sw, sh);
      const thick = small ? 1.7 : 2.2;
      const pos = (i: number): [number, number, number] => {
        const k = ease(clamp01((t - 0.62 - wait[i] * 0.34) / 0.5));
        const x = A[i * 2] + (B[i * 2] - A[i * 2]) * k,
          y = A[i * 2 + 1] + (B[i * 2 + 1] - A[i * 2 + 1]) * k,
          bow = Math.sin(k * Math.PI) * sway[i];
        return [x + bow, y - bow * 0.6, k];
      };
      // demands that belong to other pools
      const others = 1 - seg(t, 2, 2.28);
      if (others > 0) {
        const faint = seg(t, 0.55, 0.9);
        stroke(ink.soft, others * (0.5 + 0.2 * faint), thick, () => {
          for (let i = HOODIES; i < N; i++)
            if (shown[i] || faint > 0.4) {
              const [x, y, k] = pos(i);
              mark(x, y, (len[i] * (1 - k) + (small ? 3 : 5) * k) / 2, 0);
            }
        });
        // listed but never counted: unconfirmed phones and flagged sign-ups
        const left = seg(t, 2.02, 2.5);
        stroke(left > 0.02 ? ink.warn : ink.soft, left > 0 ? 1 - seg(t, 2.3, 2.6) : 0.55, thick, () => {
          for (let i = BUYERS; i < HOODIES; i++) {
            const [x, y, k] = pos(i);
            mark(x, y + left * left * sh * 0.4, (len[i] * (1 - k) + 5 * k) / 2, 0);
          }
        });
      }
      // the 500 verified hoodie buyers
      const known = seg(t, 0.95, 1.4),
        hide = seg(t, 3.12, 3.34) - seg(t, 3.93, 4.04),
        gone = seg(t, 4.98, 5.1);
      const vis = (1 - hide) * (1 - gone);
      if (vis > 0) {
        const price = lineAt(t),
          book = t > 4.2;
        const path = (keep: (i: number) => boolean) => () => {
          for (let i = 0; i < BUYERS; i++) {
            if (!keep(i) || (!shown[i] && t < 0.75)) continue;
            let [x, y, k] = pos(i),
              half = (len[i] * (1 - k) + (small ? 3 : 5) * k) / 2,
              deg = 0;
            if (t > 2) {
              const q = ease(clamp01((t - 2.02 - wait[i] * 0.28) / 0.44));
              x += (C[i * 2] - x) * q;
              y += (C[i * 2 + 1] - y) * q;
              half += ((small ? 2.4 : 5) - half) * q;
              deg = STITCH[(i * 211) % BUYERS][2] * q;
            }
            if (t > 4) {
              const q = ease(clamp01((t - 4.03 - wait[i] * 0.1) / 0.22));
              x += (D[i * 2] - x) * q;
              y += (D[i * 2 + 1] - y) * q;
              half += ((lad.w / 50) * 0.36 - half) * q;
              deg *= 1 - q;
            }
            mark(x, y, half, deg);
          }
        };
        if (book) {
          stroke(
            ink.soft,
            vis * 0.5,
            thick,
            path((i) => LIMITS[i] < price),
          );
          stroke(
            ink.accent,
            vis,
            thick,
            path((i) => LIMITS[i] >= price),
          );
        } else {
          stroke(
            ink.soft,
            vis * (1 - known) * 0.6,
            thick,
            path(() => true),
          );
          stroke(
            ink.accent,
            vis * known,
            thick,
            path(() => true),
          );
        }
      }
      // the legible messages, until they turn into marks
      if (t < 1.05) {
        g.font = `500 ${small ? 12 : 14}px Archivo, Arial, sans-serif`;
        g.fillStyle = ink.ink;
        for (const w of words) {
          const a = 1 - seg(t, 0.55 + wait[w.i] * 0.24, 0.74 + wait[w.i] * 0.24);
          if (a > 0) {
            g.globalAlpha = a;
            g.fillText(w.s, w.x, w.y);
          }
        }
      }
      g.globalAlpha = 1;

      on(map.current, t > 1.42 && t < 2.02);
      const n = Math.round(BUYERS * seg(t, 2.16, 2.68));
      if (count.current!.textContent !== String(n)) count.current!.textContent = String(n);
      on(counter.current, t > 2.12 && t < 3.06);
      on(goal.current, n >= 400);
      fade(photo.current, Math.min(seg(t, 3.04, 3.26), 1 - seg(t, 3.93, 4.05)) || (small ? 0 : seg(t, 5.06, 5.24)));
      photo.current!.style.transform =
        t > 4.5 ? `translate3d(${-19 * ease(seg(t, 5.0, 5.2))}%, 0, 0) scale(0.76)` : "none";
      const sweep = seg(t, 3.3, 3.72);
      fade(plate.current, sweep > 0 ? 1 - seg(t, 3.93, 4.05) : 0);
      wipe.current!.style.transform = `translate3d(0, ${(sweep - 1) * 100}%, 0)`;
      wiped.current!.style.transform = `translate3d(0, ${(1 - sweep) * 100}%, 0)`;
      for (const c of plate.current!.querySelectorAll<HTMLElement>("[data-y]"))
        on(c, sweep * 100 > Number(c.dataset.y));
      on(ladder.current, t > 4.2 && t < 5.02);
      bidLine.current!.style.transform = `translate3d(0, ${priceY(lineAt(t)) - lad.y}px, 0)`;
      const stage3 = t < 4.5 ? 0 : t < 4.68 ? 1 : 2;
      bidLine.current!.querySelectorAll<HTMLElement>("[data-bid]").forEach((e, i) => on(e, i === stage3));
      on(bidLine.current, t > 4.3);
      bidLine.current!.dataset.locked = String(t > 4.84);
      on(tag.current, t > 5.14);
    }
    /** What a buyer would pay at this moment of the auction. */
    function lineAt(t: number) {
      const a = TOP + (BIDS[0].pays - TOP) * drop(seg(t, 4.3, 4.38)),
        b = (BIDS[1].pays - BIDS[0].pays) * drop(seg(t, 4.5, 4.58)),
        c = (BIDS[2].pays - BIDS[1].pays) * drop(seg(t, 4.68, 4.76));
      return a + b + c;
    }

    let raf = 0,
      cur = -1,
      last = 0,
      unit = 1,
      pin = 0;
    const measure = () => {
      const li = track.current!.firstElementChild as HTMLElement;
      unit = li.offsetHeight;
      pin = parseFloat(getComputedStyle(li.firstElementChild!).top) || 0;
    };
    const goalT = () => Math.min(6, Math.max(0, (pin - track.current!.getBoundingClientRect().top) / unit));
    const frame = (now: number) => {
      const to = goalT(),
        dt = Math.min(64, now - last || 16);
      last = now;
      cur = cur < 0 ? to : cur + (to - cur) * (1 - Math.exp(-dt / 85));
      if (Math.abs(to - cur) < 0.0006) cur = to;
      draw(cur);
      raf = cur === to ? 0 : requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    const relayout = () => {
      if (gone) return;
      measure();
      layout();
      draw(Math.max(0, cur));
      kick();
    };
    let near = false;
    const io = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (near) kick();
      },
      { rootMargin: "20% 0px" },
    );
    const onScroll = () => {
      if (near) kick();
    };
    paints();
    relayout();
    if (!document.fonts.check("500 14px Archivo")) void document.fonts.load("500 14px Archivo").then(relayout);
    // The observer also reports once at the start, when there is nothing new to lay out.
    const ro = new ResizeObserver(() => {
      const box = el.getBoundingClientRect();
      if (box.width !== sw || box.height !== sh) relayout();
    });
    ro.observe(el);
    const mo = new MutationObserver(() => {
      paints();
      draw(Math.max(0, cur));
    });
    mo.observe(document.documentElement, { attributeFilter: ["class"] });
    io.observe(track.current!.parentElement!);
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      io.disconnect();
      removeEventListener("scroll", onScroll);
    };
  }, [track]);

  return (
    <div ref={stage} className="absolute inset-0">
      <div ref={photo} className="art-box invisible origin-center">
        <Garment layer="hoodie" sizes="(min-width: 1024px) 42vw, 70vw" alt="" className="size-full" />
      </div>
      <div ref={plate} className="art-box invisible">
        <div ref={wipe} className="absolute inset-0 overflow-hidden border-b-2 border-plate-hot">
          <div ref={wiped} className="absolute inset-0">
            <Garment layer="xray" sizes="(min-width: 1024px) 42vw, 70vw" alt="" className="size-full" />
          </div>
        </div>
        {COSTS.filter((c) => c.at.length).map((c) => {
          const [x, y] = c.at[c.id === "sewing" ? 1 : 0];
          return (
            <div
              key={c.id}
              data-y={y / 12.5 + 2}
              className="pop absolute"
              style={{ left: `${x / 10}%`, top: `${y / 12.5}%` }}
            >
              <span className="absolute -left-1.5 -top-1.5 size-3 rounded-full border-2 border-plate-hot bg-plate" />
              <span className="absolute left-3 top-0 flex -translate-y-1/2 items-baseline gap-2 whitespace-nowrap border border-plate-line bg-plate px-2 py-1 text-[0.8125rem] leading-none text-plate-ink">
                {c.short}
                <span className="num text-base leading-none">₹{c.cost}</span>
              </span>
            </div>
          );
        })}
      </div>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div ref={map} className="map-box pop-group">
        {[
          ["Hoodies", 517, 190, 178],
          ["Bottles", 446, 852, 128],
          ["Notebooks", 690, 838, 965],
          ["Keyboards", 37, 452, 432],
          ["No pool yet", 45, 398, 706],
        ].map(([name, n, x, y]) => (
          <span
            key={name}
            className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-bg px-1.5 text-sm leading-none"
            style={{ left: `${Number(x) / 10}%`, top: `${Number(y) / 10}%` }}
          >
            <span className={name === "Hoodies" ? "font-semibold text-accent" : "text-soft"}>{name}</span>{" "}
            <span className="num text-base">{n}</span>
          </span>
        ))}
      </div>
      <div ref={art} className="art-box">
        <div ref={counter} className="pop absolute left-[50.5%] top-[50.5%] w-[36%] -translate-x-1/2 text-center">
          <span
            ref={count}
            className="num block text-[clamp(3.2rem,7.4vw,6.6rem)] font-extrabold leading-[0.8] text-accent"
          >
            0
          </span>
          <span className="mt-1.5 block text-sm leading-tight">verified buyers</span>
          <span ref={goal} className="pop block text-sm leading-tight text-soft max-sm:hidden">
            target of 400 passed
          </span>
        </div>
      </div>
      <div ref={ladder} className="ladder-box pop-group">
        {LEVELS.map((l) => (
          <div
            key={l.price}
            className="absolute inset-x-0 border-t border-line"
            style={{ top: `${((TOP - l.price) / (TOP - BOTTOM)) * 100}%` }}
          >
            <span className="num absolute right-full top-0 -translate-y-1/2 pr-2.5 text-base text-soft">
              {formatINR(l.price)}
            </span>
          </div>
        ))}
        <div ref={bidLine} className="bid-line absolute inset-x-0 top-0">
          {BIDS.map((b) => (
            <div
              key={b.bid}
              data-bid
              className="pop absolute right-0 top-1.5 flex items-baseline gap-x-3 whitespace-nowrap bg-ink px-2.5 py-1.5 leading-none text-bg"
            >
              <span className="num text-[clamp(1.25rem,2.4vw,1.9rem)] font-bold leading-none">
                {formatINR(b.bid)} bid
              </span>
              <span className="text-[0.8125rem] sm:text-sm">
                {b.stay < 400 ? `only ${b.stay} stay` : b.stay === 500 ? "all 500 stay" : `${b.stay} stay`}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div ref={tag} className="price-tag pop">
        <PriceTag />
      </div>
    </div>
  );
}
