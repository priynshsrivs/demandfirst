// Listens for the hidden extras. It arrives after everything else, because nobody is waiting for it.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { useTourActive } from "@/demo/context";
import { still } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Dialog } from "@/ui/Dialog";
import { Done, Egg } from "@/ui/icons";
import { Belt } from "./Belt";
import { ALL, secret, SECRETS, useFound } from "./secrets";

const CHEAT = "arrowup arrowup arrowdown arrowdown arrowleft arrowright arrowleft arrowright b a";

/** What the hoodie says after so many pokes, and then the colour it turns. */
const SAYS: Record<number, string> = { 3: "Hey. I am one of 500.", 5: "Careful, that is embroidery." };
const DYES: Record<number, Colour> = { 7: "maroon", 10: "green", 13: "navy" };
const ROUND = 13;
const COLOURS = { maroon: "", green: "Bottle green. Same rule.", navy: "Back to navy. Good choice." };
type Colour = keyof typeof COLOURS;

const weave = { duration: 900, easing: "cubic-bezier(0.6, 0, 0.25, 1)" };
/** Asked for by poking or, without a pointer, by typing the colour. The old one stays until the machine has passed. */
function dye(colour: Colour) {
  const crowd = document.querySelector("[data-egg=hoodie]");
  if (!crowd) return;
  const [under, top] = crowd.querySelectorAll("img"),
    loom = crowd.querySelector(".loom")!,
    was = top.dataset.dye ?? "navy";
  if (was === colour) return;
  under.dataset.dye = was;
  top.dataset.dye = colour;
  speak(crowd, COLOURS[colour]);
  if (colour === "maroon") secret("hoodie", "Maroon? Find 399 others first.");
  if (still()) return;
  under.animate([{ opacity: 1 }, { opacity: 1 }], weave.duration);
  top.animate([{ clipPath: "inset(100% 0 0)" }, { clipPath: "inset(0)" }], weave);
  loom.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 1, transform: "translateY(-112cqw)" },
    ],
    weave,
  );
}
function speak(crowd: Element, line: string) {
  crowd.querySelector(".tickled")?.remove();
  if (!line) return;
  const p = Object.assign(document.createElement("p"), { className: "tickled", textContent: line });
  crowd.append(p);
  setTimeout(() => p.remove(), 2600);
}

function hope() {
  for (const word of document.querySelectorAll("[data-egg=hope]")) word.setAttribute("data-struck", "");
  secret("hope", "Hope is not a production plan.");
}

function hello() {
  console.log(
    "%cDemandFirst",
    "font: 800 26px Geologica, sans-serif; color: #14203a; background: #ffbf2f; padding: 6px 14px; border-radius: 10px",
  );
  console.log(
    `Looking for holes? The attack tests are in tests/live in the repository.\nLooking for secrets? There are ${ALL.length}. Start with the hoodie, it is ticklish.`,
  );
}

export default function Eggs() {
  const touring = useTourActive(),
    { pathname } = useLocation(),
    found = useFound();
  const [belt, setBelt] = useState(false),
    [list, setList] = useState(false);
  const pokes = useRef(0);

  useEffect(hello, []);
  useEffect(() => {
    setBelt(false);
    setList(false);
    pokes.current = 0;
  }, [pathname, touring]);

  useEffect(() => {
    if (touring) return;
    const start = () => {
      setBelt(true);
      secret("belt", "Nobody asked for any of this.");
    };
    let keys: string[] = [];
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input, textarea, select")) return;
      keys = [...keys, e.key.toLowerCase()].slice(-10);
      const last = keys.join("");
      if (keys.join(" ") === CHEAT) start();
      if (last.endsWith("hope")) hope();
      for (const colour in COLOURS) if (last.endsWith(colour)) dye(colour as Colour);
    };
    const taps: Record<string, number[]> = {};
    /** Touched this many times within so many seconds. */
    const often = (what: string, times: number, seconds: number) => {
      const now = performance.now();
      taps[what] = [...(taps[what] ?? []), now].filter((t) => now - t < seconds * 1000);
      if (taps[what].length < times) return false;
      taps[what] = [];
      return true;
    };
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-egg]"),
        what = el?.dataset.egg;
      if (!el || !what) return;
      if (what === "hope") hope();
      else if (what === "logo" && often(what, 5, 4)) start();
      else if (what === "lamp" && often(what, 6, 8)) {
        const menu = el.closest("dialog"); // on a phone it would cover the line
        if (menu) setTimeout(() => menu.dispatchEvent(new Event("cancel", { cancelable: true })));
        secret("lamp", "Easy. The night shift thinks it is morning.");
      } else if (what === "hoodie") {
        const n = (pokes.current = (pokes.current % ROUND) + 1),
          garment = el.querySelector(".garment")!;
        if (!still())
          garment.animate({ rotate: ["0deg", "-3.5deg", "3deg", "-2deg", "1deg", "0deg"] }, { duration: 520 });
        if (SAYS[n]) speak(el, SAYS[n]);
        if (DYES[n]) dye(DYES[n]);
      }
    };
    addEventListener("keydown", onKey);
    // before React answers the click, because it may take the clicked icon away
    addEventListener("click", onClick, true);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("click", onClick, true);
    };
  }, [touring]);

  const spot = document.getElementById("secrets");
  return (
    <>
      {found.length > 0 &&
        spot &&
        createPortal(
          <button type="button" onClick={() => setList(true)} className="link inline-flex items-center gap-1.5">
            <Egg className="size-5" />
            {found.length} of {ALL.length} secrets found
          </button>,
          spot,
        )}
      {list && (
        <Dialog title="Hidden on this site" onClose={() => setList(false)}>
          <ul className="space-y-3.5">
            {ALL.map((id) => {
              const got = found.includes(id);
              return (
                <li key={id} className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-3.5">
                  <span
                    className={cn(
                      "grid size-11 place-items-center rounded-full text-[1.45rem]",
                      got ? "bg-good-tint text-good [--duo:transparent]" : "bg-tint",
                    )}
                  >
                    {got ? <Done /> : <Egg />}
                  </span>
                  <p>
                    <strong>{got ? "Found." : "Hint."}</strong> {got ? SECRETS[id].found : SECRETS[id].hint}
                  </p>
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}
      {belt && <Belt onClose={() => setBelt(false)} />}
    </>
  );
}
