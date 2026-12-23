import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useMedia } from "@/lib/useMedia";
import { Garment } from "./art";
import { PriceTag } from "./PriceTag";

const Stage = lazy(() => import("./Stage").then((m) => ({ default: m.Stage })));
const Stills = lazy(() => import("./Stills"));

const SCENES: { title: string; body: ReactNode; still: string }[] = [
  {
    title: "500 students want one hoodie. No factory can tell.",
    body: "They ask in their own words, in English and Hinglish, from four campuses. Mixed in with everyone else’s messages, it reads as noise.",
    still: "wall",
  },
  {
    title: "The model sorts messages by meaning.",
    body: "It reads only the wording. Close in meaning lands close together, so “sardi ke liye hooded sweatshirt” sits with “1 pullover hoodie please”.",
    still: "map",
  },
  {
    title: "One group becomes one order.",
    body: "517 hoodie sign-ups arrive. 12 never confirmed a phone and 5 look wrong, so those are listed but not counted. 500 are left, past the target of 400.",
    still: "stitch",
  },
  {
    title: "Now a factory can cost it, seam by seam.",
    body: "With a real quantity and a clear spec, a quote stops being a guess. Setup is paid once and shared by 500 people.",
    still: "xray",
  },
  {
    title: "Bids drop, and lower prices keep more buyers.",
    body: "Every buyer set their own limit. At ₹720 only 200 would still pay, so that bid cannot win. ₹650 keeps 440. ₹610 keeps all 500, and locks in.",
    still: "book",
  },
  {
    title: "₹640.50, with nothing hidden in it.",
    body: "₹610 goes to the factory and ₹30.50 to DemandFirst. Buyers pay after the bid is accepted, and every hoodie made already has an owner.",
    still: "tag",
  },
];

/**
 * One scene, six steps. The words are ordinary text that scrolls normally; only
 * the picture beside them is driven by scroll position. With reduced motion each
 * step has its own still picture instead. Without JavaScript the words, the X-ray
 * and the price tag remain.
 */
export function Story() {
  const track = useRef<HTMLOListElement>(null),
    root = useRef<HTMLElement>(null);
  const moving = useMedia("(prefers-reduced-motion: no-preference)");
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "60% 0px" },
    );
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={root} aria-labelledby="story-h" className="border-t border-edge">
      <h2 id="story-h" className="sr-only">
        How 500 messages become one order
      </h2>
      <div className="story sheet-w">
        <div className="story-stage max-lg:-mx-[clamp(1.1rem,4vw,2.5rem)]" aria-hidden="true">
          {moving && near && (
            <Suspense fallback={null}>
              <Stage track={track} />
            </Suspense>
          )}
        </div>
        <ol ref={track} className="story-scenes">
          {SCENES.map((s) => (
            <li key={s.still} className="story-scene">
              <div className="story-copy">
                <h3 className="display-2 max-lg:text-[clamp(1.7rem,7vw,2.6rem)]">{s.title}</h3>
                <p className="mt-3 max-w-[40ch] text-soft lg:mt-5 lg:text-[1.0625rem]">{s.body}</p>
              </div>
              <div className="story-still mt-6 max-w-2xl lg:mt-0">
                {s.still === "xray" ? (
                  <Garment
                    layer="xray"
                    sizes="(min-width: 768px) 420px, 90vw"
                    alt="X-ray of the hoodie. Seams and stitch lines glow, and the fabric is woven from the buyers’ own messages."
                    className="h-auto w-full max-w-[26rem]"
                  />
                ) : s.still === "tag" ? (
                  <div className="max-w-sm">
                    <PriceTag />
                  </div>
                ) : (
                  near &&
                  !moving && (
                    <Suspense fallback={<div className="h-72" />}>
                      <Stills name={s.still} />
                    </Suspense>
                  )
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
