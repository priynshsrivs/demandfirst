import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { QrCode } from "lucide-react";
import { useSeat, useStore } from "@/data/store";
import { useSession } from "@/live/session";
import { cn } from "@/lib/utils";
import { Loading } from "@/ui/bits";

const LINK = {
  push: { tone: "bg-good", text: "Changes arrive at once" },
  poll: { tone: "bg-warn", text: "Checking every few seconds" },
  lost: { tone: "bg-bad", text: "No answer from the server" },
};
export function LinkStatus({ className }: { className?: string }) {
  const s = useSession();
  if (s.kind !== "on") return null;
  return (
    <p role="status" className={cn("flex items-center gap-2 text-sm", className)}>
      <span aria-hidden className={cn("size-2.5 rounded-full", LINK[s.link].tone)} />
      {LINK[s.link].text}
    </p>
  );
}

/** While a session opens. Says so when this phone has to wait in line. */
export function Opening({ label }: { label: string }) {
  const s = useSession();
  return (
    <Loading
      label={
        s.kind === "opening" && s.line
          ? "You are in line: many phones are joining from this network at once. Keep this page open, it can take two minutes. Mobile data skips the line."
          : label
      }
      className="max-w-sm"
    />
  );
}

/** In the header: how to share, or proof that you are sharing. */
export function LiveBadge() {
  const s = useSession(),
    people = useStore((x) => x.live?.people ?? 0);
  if (s.kind !== "on")
    return (
      <Link
        to="/live"
        aria-label="Share live with phones"
        className="grid size-11 place-items-center rounded-sm text-ink hover:bg-tint max-lg:hidden"
      >
        <QrCode className="size-5" aria-hidden />
      </Link>
    );
  return (
    <Link
      to="/live"
      className="flex min-h-9 items-center gap-2 whitespace-nowrap rounded-sm border border-edge px-3 text-sm font-medium hover:border-ink"
    >
      <span aria-hidden className={cn("size-2.5 rounded-full", LINK[s.link].tone)} />
      Live<span className="sr-only"> session. {LINK[s.link].text}.</span>
      {people > 0 && (
        <span className="num text-soft">
          {people}
          <span className="sr-only"> {people === 1 ? "person" : "people"}</span>
        </span>
      )}
    </Link>
  );
}

const CLOSED = {
  buyer: "Only buyers can post demands and join pools.",
  maker: "Only manufacturers can bid.",
  admin: "You can look, but only the host can accept a bid.",
};
/** On a screen that belongs to another part. The server is what enforces it. */
export function SeatNotice({ need }: { need: keyof typeof CLOSED }) {
  const seat = useSeat();
  if (seat[need]) return null;
  return (
    <p className="mb-8 max-w-[70ch] border-l-[3px] border-warn bg-tint px-4 py-3 text-[0.9375rem]">
      You joined this session as a {seat.maker ? "manufacturer" : "buyer"}. {CLOSED[need]} The server checks this, not
      the page.{" "}
      <Link to={seat.maker ? "/maker" : "/buyer"} className="link">
        Go to your screen
      </Link>
    </p>
  );
}

/** A button label that changes back after a moment, for "Copied". */
export function useFlash(ms = 1800) {
  const [on, set] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => set(false), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return [on, () => set(true)] as const;
}
