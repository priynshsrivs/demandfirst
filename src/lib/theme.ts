import { useSyncExternalStore } from "react";
import { curve, still } from "./motion";

const listeners = new Set<() => void>();
const isDark = () => document.documentElement.classList.contains("dark");

/** The browser's own bar on phones takes the colour of the page header. public/boot.js does the same before the app starts. */
export function paintBrowserBar(home: boolean, dark: boolean) {
  document
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0d1528" : home ? "#ffbf2f" : "#f4f6fb");
}

function apply(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  for (const l of listeners) l();
}
const saved = () => {
  try {
    return localStorage.getItem("df-theme");
  } catch {
    return null;
  }
};

function subscribe(l: () => void) {
  const system = matchMedia("(prefers-color-scheme: dark)"),
    follow = () => {
      if (!saved()) apply(system.matches);
    };
  listeners.add(l);
  system.addEventListener("change", follow);
  return () => {
    listeners.delete(l);
    system.removeEventListener("change", follow);
  };
}

let latest: ViewTransition | undefined;
/**
 * Switches like a lamp: the new light spreads from the button. Browsers that cannot do it switch at once.
 * So does the menu on a phone: WebKit crashes when a dialog closes in the middle of a view transition.
 */
function spread(from: Element, change: () => void) {
  if (still() || !document.startViewTransition || from.closest("dialog")) return change();
  const html = document.documentElement,
    b = from.getBoundingClientRect(),
    x = b.x + b.width / 2,
    y = b.y + b.height / 2,
    far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  html.classList.add("lamp");
  const t = (latest = document.startViewTransition(change));
  // Until it is done, Safari gives every click to the page as a whole. Finish at once, and pass the click on.
  const pass = (e: MouseEvent) => {
    if (e.target !== html) return;
    removeEventListener("click", pass);
    t.skipTransition();
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (under instanceof HTMLElement) under.click();
    else under?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  };
  addEventListener("click", pass);
  t.ready
    .then(() =>
      html.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
        { duration: 650, easing: curve("out"), pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {}); // switched again before this one began
  void t.finished.finally(() => {
    removeEventListener("click", pass);
    // unless the light was switched again in the meantime
    if (t === latest) html.classList.remove("lamp");
  });
}

/** Follows the system until someone picks a side. The prerendered page is always light. */
export function useTheme() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const toggle = (from: Element) => {
    try {
      localStorage.setItem("df-theme", dark ? "light" : "dark");
    } catch {
      /* it still changes for this visit */
    }
    spread(from, () => apply(!dark));
  };
  return { dark, toggle };
}
