import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { actions } from "@/data/store";
import { setProviderPreference } from "@/lib/embeddings";
import { cn } from "@/lib/utils";
import { sendDemoCommand, type DemoCommand } from "./bus";

interface Step {
  route: string;
  target?: string;
  title: string;
  body: string;
  command?: DemoCommand;
}

// The hoodie story, about 15 seconds per step: under 3 minutes end to end.
export const STEPS: Step[] = [
  { route: "/", target: "hero", title: "The problem", body: "500 VIT students each want a batch hoodie, spread over 4 campuses. No factory sees that as one order, so nobody makes it at a fair price." },
  { route: "/buyer", target: "demand-form", command: "buyer:prefill", title: "A buyer posts a demand", body: "Plain language, a price ceiling, a quantity and a campus. No catalogue, no SKU." },
  { route: "/buyer", target: "match-result", command: "buyer:match", title: "AI clusters the demand", body: "The text is embedded, compared by cosine similarity with every pool, and its attributes are extracted. The panel explains exactly why it was grouped." },
  { route: "/buyer", target: "match-result", command: "buyer:join", title: "Verified join", body: "An OTP check (or a ₹49 refundable commitment) filters fake demand before manufacturers see it. The buyer joins the pool." },
  { route: "/pools/vit-hoodie", target: "pool-progress", title: "Pool progress and bulk pricing", body: "501 units against a 400 target. Each volume tier lowers the indicative price; the countdown closes bidding." },
  { route: "/pools/vit-hoodie", target: "leaderboard", title: "Reverse auction", body: "Three verified manufacturers bid down: ₹720, ₹650, ₹610. Ranking blends price, rating and delivery time." },
  { route: "/maker", target: "maker-pools", title: "The manufacturer's view", body: "Factories browse verified pools: aggregate units, the buyers' ceiling and where demand sits. They quote, then see their rank live." },
  { route: "/admin", target: "admin-pools", command: "admin:award", title: "Close the auction", body: "When bidding closes the top-ranked quote wins. Tiruppur Knit Co. is awarded at ₹610 per hoodie." },
  { route: "/buyer", target: "my-pools", command: "buyer:pay", title: "Pay only now", body: "The buyer pays ₹610 plus a transparent 5% platform fee (₹30.50): ₹640.50, against an ₹800 ceiling." },
  { route: "/admin", target: "kpis", title: "Platform economics", body: "Commission booked on the hoodie pool: 501 units × ₹610 × 5%. Verification rates and city demand sit alongside." },
  { route: "/map", target: "map", title: "Hyperlocal demand", body: "Demand density by campus and city tells manufacturers where to ship and tells us where to launch next." },
  { route: "/pitch", target: "revenue", title: "The business", body: "Commission, manufacturer plans, institutional dashboards, reports and logistics referrals. Thank you." },
];

interface TourCtx {
  active: boolean;
  step: number;
  start: () => void;
  stop: () => void;
}
const Ctx = createContext<TourCtx>({ active: false, step: 0, start: () => {}, stop: () => {} });
export const useTour = () => useContext(Ctx);

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const navigate = useNavigate();

  const go = useCallback(
    (i: number) => {
      const s = STEPS[i];
      setStep(i);
      navigate(s.route);
      if (s.command) sendDemoCommand(s.command);
    },
    [navigate],
  );

  const start = useCallback(() => {
    actions.reset();
    setProviderPreference("offline"); // stage Wi-Fi is unreliable: the demo never waits on a model download
    setActive(true);
    go(0);
  }, [go]);
  const stop = useCallback(() => {
    setActive(false);
    setProviderPreference("auto");
  }, []);

  // spotlight the step's target once the (lazy) page has rendered it
  useEffect(() => {
    if (!active) return;
    const target = STEPS[step].target;
    if (!target) return;
    let tries = 0;
    let el: Element | null = null;
    const id = setInterval(() => {
      el = document.querySelector(`[data-tour="${target}"]`);
      if (el || ++tries > 40) {
        clearInterval(id);
        if (el) {
          el.setAttribute("data-tour-active", "");
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }, 100);
    return () => {
      clearInterval(id);
      document.querySelectorAll("[data-tour-active]").forEach((n) => n.removeAttribute("data-tour-active"));
    };
  }, [active, step]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      // Escape inside a dialog closes the dialog, not the tour
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, stop]);

  return (
    <Ctx.Provider value={{ active, step, start, stop }}>
      {children}
      {active && (
        <aside aria-label="Guided demo" aria-live="polite" className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md animate-fade-up rounded-xl border bg-card p-4 shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Demo mode · {step + 1} / {STEPS.length}</p>
            <button onClick={stop} className="rounded-md p-1 text-muted-foreground hover:bg-muted cursor-pointer" aria-label="Exit demo mode"><X className="size-4" /></button>
          </div>
          <h2 className="mt-1.5 text-base font-semibold">{STEPS[step].title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{STEPS[step].body}</p>
          <div className="mt-3 flex items-center gap-1" aria-hidden>
            {STEPS.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />)}
          </div>
          <div className="mt-3 flex justify-between gap-2">
            <Button variant="outline" size="sm" onClick={() => go(step - 1)} disabled={step === 0}><ArrowLeft aria-hidden />Back</Button>
            {step < STEPS.length - 1 ? (
              <Button size="sm" onClick={() => go(step + 1)} autoFocus>Next<ArrowRight aria-hidden /></Button>
            ) : (
              <Button size="sm" onClick={stop}>Finish</Button>
            )}
          </div>
        </aside>
      )}
    </Ctx.Provider>
  );
}

export function DemoButton({ className, onStarted }: { className?: string; onStarted?: () => void }) {
  const { start } = useTour();
  return (
    <Button size="sm" variant="secondary" className={className} onClick={() => { start(); onStarted?.(); }}>
      <Play aria-hidden />Demo mode
    </Button>
  );
}
