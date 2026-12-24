import { useSyncExternalStore } from "react";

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

/** Follows the system until someone picks a side. The prerendered page is always light. */
export function useTheme() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const toggle = () => {
    try {
      localStorage.setItem("df-theme", dark ? "light" : "dark");
    } catch {
      /* it still changes for this visit */
    }
    apply(!dark);
  };
  return { dark, toggle };
}
