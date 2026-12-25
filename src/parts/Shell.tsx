import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Loading, Pill } from "@/ui/bits";
import {
  Bag,
  Coins,
  Factory,
  MapFold,
  Menu,
  Moon,
  People,
  Play,
  QrCode,
  Reset,
  Shield,
  Sun,
  Test,
  type Icon,
} from "@/ui/icons";
import { forgetSecrets } from "@/eggs/secrets";
import { toast, Toaster } from "@/ui/toast";
import { useTour, useTourActive } from "@/demo/context";
import { api, store, useMode } from "@/data/store";
import type { Role } from "@/data/types";
import { paintBrowserBar, useTheme } from "@/lib/theme";
import { useScrollMemory } from "@/lib/useScrollMemory";
import { resumeSession, useSession } from "@/live/session";
import { LiveBadge } from "./live";
import { cn } from "@/lib/utils";

/** A message bubble in the shape of a D. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-9", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-ink dark:fill-accent" />
      <path
        d="M9.5 8H16a8 8 0 0 1 0 16h-3l-3.6 3.2c-.5.5-1.4.1-1.4-.6V9.5C8 8.7 8.7 8 9.5 8Z"
        className="fill-accent dark:fill-on-accent"
      />
      <path
        d="M12.4 13.6h5.4M12.4 18.4h3.2"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="stroke-ink dark:stroke-accent"
      />
    </svg>
  );
}

type Item = { to: string; label: string; icon: Icon };
const PAGES: Item[] = [
  { to: "/pools", label: "Pools", icon: People },
  { to: "/map", label: "Map", icon: MapFold },
  { to: "/ai", label: "The AI", icon: Test },
  { to: "/pitch", label: "Business", icon: Coins },
];
const ROLES: (Item & { role: Role })[] = [
  { to: "/buyer", label: "Buyer", role: "buyer", icon: Bag },
  { to: "/maker", label: "Manufacturer", role: "maker", icon: Factory },
  { to: "/admin", label: "Admin", role: "admin", icon: Shield },
];
const SHARE: Item = { to: "/live", label: "Share it live", icon: QrCode };

/** The hidden extras. If they cannot be loaded, nothing is missing. */
const Eggs = lazy<ComponentType>(() => import("@/eggs/Eggs").catch(() => ({ default: () => null })));

export async function resetDemo() {
  try {
    await api.reset();
    forgetSecrets();
    toast.success("Demo reset", "The hoodie pool is back to 500 verified buyers and three bids.");
  } catch (e) {
    toast.error("Could not reset", (e as Error).message);
  }
}

function DemoButton({ onStart, className }: { onStart?: () => void; className?: string }) {
  const { start } = useTour();
  return (
    <Button
      size="sm"
      className={cn("rounded-full", className)}
      onClick={() => {
        onStart?.();
        start("full");
      }}
    >
      <Play />
      Run the demo
    </Button>
  );
}
function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      data-egg="lamp"
      onClick={(e) => toggle(e.currentTarget)}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid size-11 shrink-0 place-items-center rounded-full text-[1.4rem] text-ink hover:bg-tint"
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

export function Shell() {
  const [menu, setMenu] = useState(false);
  const [settled, setSettled] = useState(false);
  const { pathname } = useLocation();
  const mode = useMode();
  const touring = useTourActive();
  const shared = useSession().kind === "on"; // its badge needs room in the top bar, so something else makes way
  const { dark } = useTheme();
  const first = useRef(true);
  const role = ROLES.find((r) => pathname.startsWith(r.to)),
    home = pathname === "/";

  const demoRuns = () => !!sessionStorage.getItem("df-tour"); // it does its own scrolling
  useScrollMemory(demoRuns);
  useEffect(() => {
    setMenu(false);
    if (first.current) {
      first.current = false;
      return;
    }
    if (demoRuns()) return;
    document.getElementById("main")?.focus({ preventScroll: true }); // a new page starts at its top for keyboards and screen readers too
  }, [pathname]);
  useEffect(() => paintBrowserBar(home, dark), [home, dark]);
  useEffect(() => {
    if (role && store.get().role !== role.role) api.setRole(role.role);
  }, [role]);
  useEffect(() => store.onNotice((n) => toast[n.kind](n.title, n.body)), []);
  useEffect(() => {
    void resumeSession();
    const t = setTimeout(() => setSettled(true), 1500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className={cn("flex min-h-dvh flex-col", touring && "pb-52 md:pb-32")}>
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only z-50 rounded-md bg-surface px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <header
        className={cn("sticky top-0 z-30 border-b", home ? "on-hero border-transparent bg-hero" : "border-line bg-bg")}
      >
        <div className="sheet-w flex h-16 items-center gap-3">
          <Link to="/" aria-label="DemandFirst, home" data-egg="logo" className="flex items-center gap-2.5">
            <Mark />
            <span
              className={cn(
                "font-display text-[1.25rem] font-bold leading-none tracking-[-0.035em]",
                shared && "max-[22.5rem]:hidden",
              )}
            >
              DemandFirst
            </span>
          </Link>
          <nav aria-label="Pages" className="hidden items-center lg:flex xl:ml-4">
            {PAGES.map((p) => (
              <NavLink
                key={p.to}
                to={p.to}
                className={({ isActive }) =>
                  cn(
                    "relative isolate flex h-11 items-center whitespace-nowrap rounded-full px-2.5 text-base font-medium text-soft hover:text-ink xl:px-3.5",
                    isActive && "font-semibold text-ink",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <Pill group="pages" className="inset-x-2.5 bottom-0.5 top-auto h-1 bg-accent xl:inset-x-3.5" />
                    )}
                    {p.label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <nav aria-label="Roles" className="mr-1 hidden items-center rounded-full bg-tint p-1 lg:flex">
              {ROLES.map((r) => (
                <NavLink
                  key={r.to}
                  to={r.to}
                  className={({ isActive }) =>
                    cn(
                      "relative isolate flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[0.9375rem] font-semibold transition-colors xl:px-3.5",
                      isActive ? "text-on-strong dark:[--duo:#fff]" : "text-soft hover:text-ink",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <Pill group="roles" className="bg-strong" />}
                      <r.icon className="text-[1.2rem] max-xl:hidden" />
                      {r.label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
            <LiveBadge />
            <DemoButton className={shared ? "max-md:hidden lg:max-[71rem]:hidden" : "max-xs:hidden"} />
            <span className="-mr-2 max-lg:hidden">
              <ThemeButton />
            </span>
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-label="Open menu"
              className="-mr-2 grid size-11 place-items-center rounded-full text-[1.6rem] hover:bg-tint lg:hidden"
            >
              <Menu />
            </button>
          </div>
        </div>
        {home && <span aria-hidden className="thread" />}
      </header>

      {menu && (
        <Dialog title="Menu" onClose={() => setMenu(false)}>
          <nav aria-label="All pages" className="grid grid-cols-2 gap-2.5">
            {[...ROLES, ...PAGES, SHARE].map((p) => (
              <NavLink
                key={p.to}
                to={p.to}
                onClick={() => setMenu(false)}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-14 items-center gap-2.5 rounded-lg px-3.5 font-semibold leading-tight",
                    isActive ? "bg-accent text-on-accent [--duo:#fff]" : "bg-tint text-ink",
                  )
                }
              >
                <p.icon className="shrink-0 text-[1.6rem]" />
                {p.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <DemoButton onStart={() => setMenu(false)} />
            <Button
              kind="line"
              size="sm"
              className="rounded-full"
              onClick={() => {
                setMenu(false);
                void resetDemo();
              }}
            >
              <Reset />
              Reset demo
            </Button>
            <ThemeButton />
          </div>
        </Dialog>
      )}

      <main id="main" tabIndex={-1} className={cn("flex-1 outline-none", !home && "max-lg:pb-20")}>
        <Suspense
          fallback={
            <div className="sheet-w min-h-[80vh] py-16">
              <Loading label="Opening" className="max-w-sm" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <footer className={cn("on-deep bg-deep text-on-deep", !home && "mt-6")}>
        <div
          className={cn("sheet-w grid gap-x-12 gap-y-9 py-12 md:grid-cols-[1.7fr_1fr_1fr]", !home && "max-lg:pb-32")}
        >
          <div>
            <p className="display-3 max-w-[22ch]">
              Don’t manufacture and <span data-egg="hope">hope</span> people buy.{" "}
              <span className="text-accent">Find buyers, then manufacture.</span>
            </p>
            <p className="mt-4 max-w-[48ch] text-[0.9375rem] text-on-deep-soft">
              A hackathon prototype. Buyers, manufacturers, payments and text messages are simulated. The language
              model, the matching and the rules are real, and run{" "}
              {mode === "live" ? "on this device and our server" : "on this device"}.
            </p>
          </div>
          <ul className="space-y-2.5">
            {[...PAGES, { to: "/pools/vit-hoodie", label: "The hoodie order" }, SHARE].map((p) => (
              <li key={p.to}>
                <Link to={p.to} className="link">
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="space-y-2.5">
            {ROLES.map((r) => (
              <li key={r.to}>
                <Link to={r.to} className="link">
                  {r.label} view
                </Link>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => void resetDemo()} className="link">
                Reset the demo
              </button>
            </li>
            <li>
              <a href="https://github.com/priynshsrivs/demandfirst" className="link">
                Source code
              </a>
            </li>
            <li id="secrets" className="empty:hidden" />
          </ul>
        </div>
      </footer>

      {!home && !touring && (
        <nav
          aria-label="Roles, quick switch"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] shadow-lift lg:hidden"
        >
          {[PAGES[0], ...ROLES].map((r) => (
            <NavLink
              key={r.to}
              to={r.to}
              className={({ isActive }) =>
                cn(
                  "flex min-h-17 flex-col items-center justify-center gap-0.5 text-[0.8125rem] font-semibold",
                  isActive ? "text-ink" : "text-soft",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      "relative isolate grid h-8 w-14 place-items-center text-[1.45rem]",
                      isActive && "text-on-accent [--duo:#fff]",
                    )}
                  >
                    {isActive && <Pill group="quick" className="bg-accent" />}
                    <r.icon />
                  </span>
                  {r.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      )}
      {settled && (
        <Suspense fallback={null}>
          <Eggs />
        </Suspense>
      )}
      <Toaster />
    </div>
  );
}
