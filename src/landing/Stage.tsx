import { useLayoutEffect, useRef } from "react";
import marksData from "@/data/hoodie-marks.json";
import mapPoints from "@/data/map-points.json";
import storyData from "@/data/story.json";
import { allIn } from "@/data/pricing";
import { cn, formatINR } from "@/lib/utils";
import { Done } from "@/ui/icons";
import { Garment, Pin, PINS } from "./art";
import { PriceTag } from "./PriceTag";

// The moving half of the scroll story. One canvas draws every demand as a short
// rounded mark, because 1,735 separately composited elements would be slower than
// one bitmap; everything else on the stage moves by transform and opacity only.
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
const FONT = "500 14px Figtree";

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
  const sun = useRef<HTMLDivElement>(null),
    photo = useRef<HTMLDivElement>(null),
    pins = useRef<HTMLDivElement>(null);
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
    let words: { s: string; i: number; w: number }[] = [];
    let sw = 0,
      sh = 0,
      small = false,
      aside = 0,
      lad = { x: 0, y: 0, w: 0, h: 0 };
    const ink = { dot: "", ink: "", strong: "", bubble: "", bad: "", "on-accent": "" };
    const paints = () => {
      const c = getComputedStyle(document.documentElement);
      for (const k of Object.keys(ink) as (keyof typeof ink)[]) ink[k] = c.getPropertyValue(`--${k}`);
    };
    const type = () => {
      g.font = `500 ${small ? 12 : 14.5}px Figtree, Arial, sans-serif`;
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
      g.lineCap = "round";
      const rel = (e: HTMLElement) => {
        const r = e.getBoundingClientRect();
        return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      };
      const a = rel(art.current!),
        m = rel(map.current!);
      aside = a.w * -0.27;
      lad = rel(ladder.current!);
      const rand = rng(7);

      // 1. a wall of messages: some near enough to read, the rest only small shapes
      type();
      const high = small ? 28 : 36,
        pad = small ? 11 : 15,
        rows = Math.floor(sh / (high + (small ? 16 : 24))),
        pitch = sh / rows;
      const taken: [number, number, number][] = [];
      words = [];
      const order = TEXTS.map((_, i) => i).sort((p, q) => ((p * 37) % 64) - ((q * 37) % 64));
      for (let r = 0; r < rows; r++) {
        let x = -20 - rand() * (small ? 130 : 210);
        while (x < sw - 40 && words.length < order.length) {
          const [i, s] = TEXTS[order[words.length]],
            w = g.measureText(s).width + pad * 2,
            y = (r + 0.5) * pitch + (rand() - 0.5) * (small ? 5 : 9);
          taken.push([x, y, x + w]);
          words.push({ s, i, w });
          A[i * 2] = x + w / 2;
          A[i * 2 + 1] = y;
          x += w + (small ? 34 : 60) + rand() * (small ? 70 : 150);
        }
      }
      const free: [number, number, number][] = [],
        row = small ? 11 : 15;
      for (let y = row * 0.6; y < sh; y += row)
        for (let x = -rand() * 24; x < sw;) {
          const l = (small ? 4 : 6) + rand() * (small ? 9 : 16);
          if (!taken.some((t) => Math.abs(t[1] - y) < high / 2 + 6 && x < t[2] + 9 && x + l > t[0] - 9))
            free.push([x + l / 2, y, l]);
          x += l + (small ? 11 : 16) + (rand() < 0.2 ? 30 * rand() : 0);
        }
      for (let i = free.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [free[i], free[j]] = [free[j], free[i]];
      }
      const read = new Set(words.map((w) => w.i));
      for (let i = 0; i < N; i++) {
        const f = free[i % free.length];
        if (!read.has(i)) {
          A[i * 2] = f[0];
          A[i * 2 + 1] = f[1];
        }
        len[i] = read.has(i) ? 1 : f[2];
        shown[i] = i < free.length && !read.has(i) ? 1 : 0;
        // 2. where the model puts it
        B[i * 2] = m.x + (XY[i][0] / 1000) * m.w;
        B[i * 2 + 1] = m.y + (XY[i][1] / 1000) * m.h;
        wait[i] = rand();
        sway[i] = (rand() - 0.5) * (small ? 40 : 90);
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
        D[i * 2 + 1] = priceY(p) + (Math.floor(n / per) + 1) * (small ? 5.4 : 8.6);
      }
    }
    const priceY = (p: number) => lad.y + ((TOP - p) / (TOP - BOTTOM)) * lad.h;

    const mark = (x: number, y: number, half: number, deg: number) => {
      const c = deg ? Math.cos(deg * 0.0174533) * half : half,
        s = deg ? Math.sin(deg * 0.0174533) * half : 0;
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
    /** The same circle as .sun-box in the style sheet. */
    const disc = () => {
      g.beginPath();
      g.arc(sw / 2, sh / 2, Math.min(sh * 0.84, sw * 0.92) / 2, 0, 7);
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
      const thick = small ? 3.4 : 5;
      const pos = (i: number): [number, number, number] => {
        const k = ease(clamp01((t - 0.62 - wait[i] * 0.34) / 0.5));
        const x = A[i * 2] + (B[i * 2] - A[i * 2]) * k,
          y = A[i * 2 + 1] + (B[i * 2 + 1] - A[i * 2 + 1]) * k,
          bow = Math.sin(k * Math.PI) * sway[i];
        return [x + bow, y - bow * 0.6, k];
      };
      // a message is a short bar in the wall and a round dot on the map
      const half = (i: number, k: number) => (len[i] * (1 - k)) / 2 + 0.05;
      const early = 0.55 + 0.45 * seg(t, 0.55, 0.95);
      // demands that belong to other pools
      const others = 1 - seg(t, 2, 2.28);
      if (others > 0) {
        const all = seg(t, 0.55, 0.9) > 0.4;
        stroke(ink.dot, others * early, thick, () => {
          for (let i = HOODIES; i < N; i++)
            if (shown[i] || all) {
              const [x, y, k] = pos(i);
              mark(x, y, half(i, k), 0);
            }
        });
        // listed but never counted: unconfirmed phones and flagged sign-ups
        const left = seg(t, 2.02, 2.5);
        stroke(left > 0.02 ? ink.bad : ink.dot, left > 0 ? 1 - seg(t, 2.3, 2.6) : early, thick, () => {
          for (let i = BUYERS; i < HOODIES; i++) {
            const [x, y, k] = pos(i);
            mark(x, y + left * left * sh * 0.4, half(i, k), 0);
          }
        });
      }

      // the circle the hoodie comes together on, and the hoodie itself
      const sunny = seg(t, 2.08, 2.34),
        off = seg(t, 3.93, 4.05),
        last = small ? 0 : seg(t, 5.06, 5.24);
      fade(sun.current, Math.min(sunny, 1 - off) || last);
      fade(photo.current, Math.min(seg(t, 3.04, 3.26), 1 - off) || last);
      const side = t > 4.5 ? `translate3d(${aside * ease(seg(t, 5.0, 5.2))}px, 0, 0) scale(0.68)` : "none";
      photo.current!.style.transform = sun.current!.style.transform = side;

      // the 500 verified hoodie buyers
      const known = seg(t, 0.95, 1.4),
        hide = seg(t, 3.12, 3.34) - seg(t, 3.93, 4.04),
        vis = (1 - hide) * (1 - seg(t, 4.98, 5.1));
      if (vis > 0) {
        const price = lineAt(t);
        const path = (keep: (i: number) => boolean) => () => {
          for (let i = 0; i < BUYERS; i++) {
            if (!keep(i) || (!shown[i] && t < 0.75)) continue;
            let [x, y, k] = pos(i),
              h = half(i, k),
              deg = 0;
            if (t > 2) {
              const q = ease(clamp01((t - 2.02 - wait[i] * 0.28) / 0.44));
              x += (C[i * 2] - x) * q;
              y += (C[i * 2 + 1] - y) * q;
              h += ((small ? 1.6 : 3) - h) * q;
              deg = STITCH[(i * 211) % BUYERS][2] * q;
            }
            if (t > 4) {
              const q = ease(clamp01((t - 4.03 - wait[i] * 0.1) / 0.22));
              x += (D[i * 2] - x) * q;
              y += (D[i * 2 + 1] - y) * q;
              h += (0.05 - h) * q;
              deg *= 1 - q;
            }
            mark(x, y, h, deg);
          }
        };
        const everyone = path(() => true);
        if (t > 4.2) {
          const size = small ? 4 : 6.4;
          stroke(
            ink.dot,
            vis,
            size,
            path((i) => LIMITS[i] < price),
          );
          stroke(
            ink.strong,
            vis,
            size,
            path((i) => LIMITS[i] >= price),
          );
        } else {
          const lit = sunny * (1 - off),
            width = thick + ((small ? 3 : 4) - thick) * lit;
          stroke(ink.dot, vis * (1 - known) * early, thick, everyone);
          stroke(ink.strong, vis * known * (1 - lit), width, everyone);
          if (lit > 0) {
            // navy where the circle is behind it, in either theme
            g.save();
            disc();
            g.clip();
            stroke(ink["on-accent"], vis * known * lit, width, everyone);
            g.restore();
            g.save();
            disc();
            g.rect(0, 0, sw, sh);
            g.clip("evenodd");
            stroke(ink.strong, vis * known * lit, width, everyone);
            g.restore();
          }
        }
      }

      // the messages you can read, until they shrink into dots
      if (t < 1.05) {
        type();
        g.textAlign = "center";
        g.textBaseline = "middle";
        const high = small ? 28 : 36;
        for (const w of words) {
          const k = seg(t, 0.55 + wait[w.i] * 0.24, 0.78 + wait[w.i] * 0.24);
          if (k === 1) continue;
          const [x, y] = pos(w.i);
          g.save();
          g.translate(x, y);
          g.scale(1 - 0.8 * k, 1 - 0.8 * k);
          g.globalAlpha = 1 - k * k;
          g.fillStyle = ink.bubble;
          g.beginPath();
          const r = high / 2;
          if (g.roundRect) g.roundRect(-w.w / 2, -r, w.w, high, [r, r, r, 5]);
          else g.rect(-w.w / 2, -r, w.w, high);
          g.fill();
          g.fillStyle = ink.ink;
          g.fillText(w.s, 0, 1);
          g.restore();
        }
      }
      g.globalAlpha = 1;

      on(map.current, t > 1.42 && t < 2.02);
      const n = Math.round(BUYERS * seg(t, 2.16, 2.68));
      if (count.current!.textContent !== String(n)) count.current!.textContent = String(n);
      on(counter.current, t > 2.12 && t < 3.06);
      on(goal.current, n >= 400);
      fade(pins.current, t > 3.2 ? 1 - off : 0);
      pins.current!.querySelectorAll<HTMLElement>("[data-pin]").forEach((e, i) => on(e, t > 3.3 + i * 0.1));
      on(ladder.current, t > 4.2 && t < 5.02);
      bidLine.current!.style.transform = `translate3d(0, ${priceY(lineAt(t)) - lad.y}px, 0)`;
      const which = t < 4.5 ? 0 : t < 4.68 ? 1 : 2;
      bidLine.current!.querySelectorAll<HTMLElement>("[data-bid]").forEach((e, i) => on(e, i === which));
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
    if (!document.fonts.check(FONT)) void document.fonts.load(FONT).then(relayout);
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
      <div ref={sun} className="sun-box invisible" />
      <div ref={photo} className="art-box invisible">
        <Garment sizes="(min-width: 1024px) 42vw, 70vw" alt="" className="size-full" />
      </div>
      <div ref={pins} className="art-box invisible">
        {PINS.map((p) => (
          <Pin key={p.id} {...p} className="callout pop" />
        ))}
      </div>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div ref={map} className="map-box pop-group">
        {[
          ["Hoodies", 517, 190, 172],
          ["Bottles", 446, 852, 122],
          ["Notebooks", 690, 838, 972],
          ["Keyboards", 37, 452, 432],
          ["No pool yet", 45, 398, 706],
        ].map(([name, n, x, y], i) => (
          <span
            key={name}
            className={cn(
              "absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-3 py-1.5 text-[0.9375rem] font-semibold leading-none max-sm:px-2.5 max-sm:text-[0.8125rem]",
              i ? "bg-[var(--bubble)]" : "bg-accent text-on-accent",
            )}
            style={{ left: `${Number(x) / 10}%`, top: `${Number(y) / 10}%` }}
          >
            {name} <span className={cn("num", i > 0 && "text-soft")}>{n}</span>
          </span>
        ))}
      </div>
      <div ref={art} className="art-box text-on-accent">
        <div ref={counter} className="pop absolute left-[50.5%] top-[50%] w-[40%] -translate-x-1/2 text-center">
          <span ref={count} className="num block text-[clamp(3.2rem,7.2vw,6.4rem)] font-extrabold leading-[0.9]">
            0
          </span>
          <span className="mt-1 block font-semibold leading-tight max-sm:text-[0.8125rem]">verified buyers</span>
          <span
            ref={goal}
            className="chip callout pop absolute left-1/2 top-[calc(100%+22cqh)] -ml-20 w-40 justify-center bg-white py-2 max-lg:hidden"
          >
            <Done className="text-[#1a7046] [--duo:#dcf3e5]" />
            Target of 400
          </span>
        </div>
      </div>
      <div ref={ladder} className="ladder-box pop-group">
        {LEVELS.map((l) => (
          <div
            key={l.price}
            className="absolute inset-x-0 border-t-[1.5px] border-rim"
            style={{ top: `${((TOP - l.price) / (TOP - BOTTOM)) * 100}%` }}
          >
            <span className="num absolute right-full top-0 -translate-y-1/2 pr-2.5 text-[0.9375rem]">
              {formatINR(l.price)}
            </span>
          </div>
        ))}
        <p className="absolute left-0 top-full pt-4 text-[0.9375rem] leading-snug max-sm:pt-1 max-sm:text-[0.8125rem]">
          One dot is one buyer, at the most they would pay.
        </p>
        <div ref={bidLine} className="bid-line absolute inset-x-0 top-0">
          {BIDS.map((b) => (
            <div
              key={b.bid}
              data-bid
              className="pop absolute right-0 top-2 flex items-baseline gap-x-3 whitespace-nowrap rounded-lg px-4 py-2.5 leading-none shadow-lift"
            >
              <span className="num text-[clamp(1.2rem,2.2vw,1.7rem)] font-bold leading-none">
                {formatINR(b.bid)} bid
              </span>
              <span className="text-sm font-semibold sm:text-base">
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
