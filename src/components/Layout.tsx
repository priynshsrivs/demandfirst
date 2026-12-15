import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Factory, Menu, Moon, RotateCcw, ShieldCheck, ShoppingBag, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { actions, store } from "@/data/store";
import { DemoButton } from "@/demo/tour";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn("inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight", className)} aria-label="DemandFirst home">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path d="M9 22V10h6a6 6 0 0 1 0 12H9Z" fill="none" stroke="white" strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="22.5" cy="10" r="2.5" fill="#c7d2fe" />
      </svg>
      DemandFirst
    </Link>
  );
}

const NAV = [
  { to: "/pools", label: "Pools" },
  { to: "/map", label: "Demand map" },
  { to: "/pitch", label: "Pitch" },
];
const ROLES = [
  { to: "/buyer", label: "Buyer", icon: ShoppingBag, role: "buyer" as const },
  { to: "/maker", label: "Manufacturer", icon: Factory, role: "maker" as const },
  { to: "/admin", label: "Admin", icon: ShieldCheck, role: "admin" as const },
];

function resetDemo() {
  actions.reset();
  toast.success("Demo reset", { description: "Seed data restored: hoodie pool at 500 buyers with 3 live quotes." });
}

export function Layout() {
  const { dark, toggle } = useTheme();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    setMenu(false);
    const r = ROLES.find((x) => pathname.startsWith(x.to));
    if (r) actions.setRole(r.role);
  }, [pathname]);

  useEffect(() => store.onNotice((n) => toast[n.kind === "error" ? "error" : n.kind === "success" ? "success" : "info"](n.title, { description: n.body })), []);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn("rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground", isActive && "text-foreground bg-muted")}>{n.label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <nav aria-label="Switch role" className="flex items-center rounded-lg bg-muted p-1">
              {ROLES.map((r) => (
                <NavLink key={r.to} to={r.to} className={({ isActive }) => cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-all hover:text-foreground", isActive && "bg-card text-foreground shadow-sm")}>
                  <r.icon className="size-3.5" aria-hidden />{r.label}
                </NavLink>
              ))}
            </nav>
            <DemoButton />
            <Button variant="ghost" size="icon" onClick={resetDemo} aria-label="Reset demo data" title="Reset demo data"><RotateCcw /></Button>
            <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>{dark ? <Sun /> : <Moon />}</Button>
          </div>
          <Button variant="ghost" size="icon" className="ml-auto md:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu /></Button>
        </div>
      </header>

      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogContent className="top-4 translate-y-0">
          <DialogTitle>Menu</DialogTitle>
          <nav aria-label="Mobile" className="grid gap-1">
            {[...NAV, ...ROLES].map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn("rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted", isActive && "bg-muted")}>{n.label}{"role" in n ? " view" : ""}</NavLink>
            ))}
          </nav>
          <div className="grid grid-cols-3 gap-2">
            <DemoButton onStarted={() => setMenu(false)} />
            <Button variant="outline" size="sm" onClick={resetDemo}><RotateCcw aria-hidden />Reset</Button>
            <Button variant="outline" size="sm" onClick={toggle}>{dark ? <Sun aria-hidden /> : <Moon aria-hidden />}{dark ? "Light" : "Dark"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-2 text-sm text-muted-foreground">Don't manufacture and hope people buy. Find buyers, then manufacture.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm sm:grid-cols-3">
            <Link className="text-muted-foreground hover:text-foreground" to="/pools">Browse pools</Link>
            <Link className="text-muted-foreground hover:text-foreground" to="/buyer">Post a demand</Link>
            <Link className="text-muted-foreground hover:text-foreground" to="/maker">For manufacturers</Link>
            <Link className="text-muted-foreground hover:text-foreground" to="/admin">Institution dashboard</Link>
            <Link className="text-muted-foreground hover:text-foreground" to="/map">Demand map</Link>
            <Link className="text-muted-foreground hover:text-foreground" to="/pitch">Business model</Link>
          </nav>
        </div>
        <p className="mx-auto max-w-7xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">Hackathon prototype. Payments, SMS and manufacturers are simulated; demand clustering runs for real in your browser.</p>
      </footer>
    </div>
  );
}
