import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Factory, Menu, Moon, Play, RotateCcw, ShieldCheck, ShoppingBag, Sun, LayoutList } from "lucide-react";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Loading } from "@/ui/bits";
import { toast, Toaster } from "@/ui/toast";
import { useTour, useTourActive } from "@/demo/context";
import { api, store, useMode } from "@/data/store";
import type { Role } from "@/data/types";
import { useTheme } from "@/lib/theme";
import { useScrollMemory } from "@/lib/useScrollMemory";
import { resumeSession, useSession } from "@/live/session";
import { LiveBadge } from "./live";
import { cn } from "@/lib/utils";

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="3" fill="var(--accent)" />
      <path d="M12.5 6.5h4.2a9.5 9.5 0 0 1 0 19h-4.2" fill="none" stroke="var(--on-accent)" strokeWidth="4" />
      <path d="M5 10.5h9M8 16h6M4 21.5h10" stroke="var(--on-accent)" strokeWidth="2.6" />
    </svg>
  );
}

const PAGES = [
  { to: "/pools", label: "Pools" },
  { to: "/map", label: "Demand map" },
  { to: "/ai", label: "The AI, tested" },
  { to: "/pitch", label: "Business" },
];
const ROLES: { to: string; label: string; role: Role; icon: typeof Factory }[] = [
  { to: "/buyer", label: "Buyer", role: "buyer", icon: ShoppingBag },
  { to: "/maker", label: "Manufacturer", role: "maker", icon: Factory },
  { to: "/admin", label: "Admin", role: "admin", icon: ShieldCheck },
];

const SHARE = { to: "/live", label: "Share it live" };

export async function resetDemo() {
  try {
    await api.reset();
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
      className={className}
      onClick={() => {
        onStart?.();
        start("full");
      }}
    >
      <Play aria-hidden />
      Run the demo
    </Button>
  );
}
function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid size-11 place-items-center rounded-sm text-ink hover:bg-tint"
    >
      {dark ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
    </button>
  );
}

export function Shell() {
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const mode = useMode();
  const touring = useTourActive();
  const session = useSession();
  const first = useRef(true);
  const role = ROLES.find((r) => pathname.startsWith(r.to));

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
  useEffect(() => {
    if (role && store.get().role !== role.role) api.setRole(role.role);
  }, [role]);
  useEffect(() => store.onNotice((n) => toast[n.kind](n.title, n.body)), []);
  useEffect(() => {
    void resumeSession();
  }, []);

  const link = ({ isActive }: { isActive: boolean }) =>
    cn(
      "relative flex h-14 items-center px-1 text-[0.9375rem] font-medium text-soft hover:text-ink",
      isActive && "text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-accent",
    );
  return (
    <div className={cn("flex min-h-dvh flex-col", touring && "pb-52 md:pb-32")}>
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only z-50 bg-surface px-4 py-3 font-medium focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-edge bg-bg">
        <div className="sheet-w flex h-14 items-center gap-6">
          <Link to="/" aria-label="DemandFirst, home" className="flex items-center gap-2.5">
            <Mark />
            <span className="font-display text-[1.45rem] font-bold leading-none [font-stretch:80%]">DemandFirst</span>
          </Link>
          <nav aria-label="Pages" className="ml-2 hidden items-center gap-6 lg:flex">
            {PAGES.map((p) => (
              <NavLink key={p.to} to={p.to} className={link}>
                {p.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <nav aria-label="Roles" className="mr-3 hidden items-center gap-5 border-l border-line pl-6 lg:flex">
              {ROLES.map((r) => (
                <NavLink key={r.to} to={r.to} className={link}>
                  {r.label}
                </NavLink>
              ))}
            </nav>
            <LiveBadge />
            <DemoButton className={session.kind === "on" ? "max-md:hidden" : "max-xs:hidden"} />
            <span className="max-lg:hidden">
              <ThemeButton />
            </span>
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-label="Open menu"
              className="-mr-2 grid size-11 place-items-center rounded-sm hover:bg-tint lg:hidden"
            >
              <Menu className="size-6" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      {menu && (
        <Dialog title="Menu" onClose={() => setMenu(false)}>
          <nav aria-label="All pages" className="border-t border-line">
            {[...PAGES, ...ROLES, SHARE].map((p) => (
              <NavLink
                key={p.to}
                to={p.to}
                onClick={() => setMenu(false)}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-12 items-center border-b border-line text-lg font-medium",
                    isActive ? "text-accent" : "text-ink",
                  )
                }
              >
                {p.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-5 flex items-center gap-2">
            <DemoButton onStart={() => setMenu(false)} className="flex-1" />
            <Button
              kind="line"
              size="sm"
              className="flex-1"
              onClick={() => {
                setMenu(false);
                void resetDemo();
              }}
            >
              <RotateCcw aria-hidden />
              Reset demo
            </Button>
            <ThemeButton />
          </div>
        </Dialog>
      )}

      <main id="main" tabIndex={-1} className={cn("flex-1 outline-none", pathname !== "/" && "max-lg:pb-20")}>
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

      <footer className="border-t border-edge">
        <div
          className={cn(
            "sheet-w grid gap-x-10 gap-y-8 py-10 md:grid-cols-[1.4fr_1fr_1fr]",
            pathname !== "/" && "max-lg:pb-28",
          )}
        >
          <div>
            <p className="display-4 max-w-[24ch]">
              Don’t manufacture and hope people buy. Find buyers, then manufacture.
            </p>
            <p className="mt-4 max-w-[48ch] text-sm text-soft">
              A hackathon prototype. Buyers, manufacturers, payments and text messages are simulated. The language
              model, the matching and the rules are real, and run{" "}
              {mode === "live" ? "on this device and our server" : "on this device"}.
            </p>
          </div>
          <ul className="space-y-2 text-[0.9375rem]">
            {[...PAGES, { to: "/pools/vit-hoodie", label: "The hoodie order" }, SHARE].map((p) => (
              <li key={p.to}>
                <Link to={p.to} className="link text-ink">
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="space-y-2 text-[0.9375rem]">
            {ROLES.map((r) => (
              <li key={r.to}>
                <Link to={r.to} className="link text-ink">
                  {r.label} view
                </Link>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => void resetDemo()} className="link text-ink">
                Reset the demo
              </button>
            </li>
            <li>
              <a href="https://github.com/priynshsrivs/demandfirst" className="link text-ink">
                Source code
              </a>
            </li>
          </ul>
        </div>
      </footer>

      {pathname !== "/" && !touring && (
        <nav
          aria-label="Roles, quick switch"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {[{ to: "/pools", label: "Pools", icon: LayoutList }, ...ROLES].map((r) => (
            <NavLink
              key={r.to}
              to={r.to}
              className={({ isActive }) =>
                cn(
                  "flex min-h-15 flex-col items-center justify-center gap-1 border-t-[3px] text-[0.8125rem] font-medium",
                  isActive ? "border-accent text-ink" : "border-transparent text-soft",
                )
              }
            >
              <r.icon className="size-5" aria-hidden />
              {r.label}
            </NavLink>
          ))}
        </nav>
      )}
      <Toaster />
    </div>
  );
}
