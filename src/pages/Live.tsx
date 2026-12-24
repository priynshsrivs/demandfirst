import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useStore } from "@/data/store";
import type { LiveInfo } from "@/data/types";
import { joinLink, spoken } from "@/live/config";
import { leaveSession, openSession, probe, useSession } from "@/live/session";
import { whenSeen } from "@/lib/motion";
import { LinkStatus, Opening, useFlash } from "@/parts/live";
import { Qr } from "@/parts/Qr";
import { resetDemo } from "@/parts/Shell";
import { cn, formatNum } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Input } from "@/ui/Field";
import { ArrowRight, Check, Copy, Phone, QrCode, Reset, ShieldAlert, SignOut } from "@/ui/icons";
import { PageHead, Problem, Section, Tally } from "@/ui/bits";
import { toast } from "@/ui/toast";

export function CodeForm({
  error,
  onCode,
  busy,
}: {
  error?: string | null;
  onCode: (code: string) => void;
  busy?: boolean;
}) {
  const [code, setCode] = useState(""),
    [short, setShort] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const plain = code.replace(/[^0-9a-z]/gi, "").toUpperCase();
    setShort(plain.length !== 8);
    if (plain.length === 8) onCode(plain);
  };
  return (
    <form onSubmit={submit} className="grid max-w-sm gap-4" noValidate>
      <Input
        label="Session code"
        value={code}
        onChange={(e) => {
          setCode(e.target.value.toUpperCase());
          setShort(false);
        }}
        maxLength={12}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="ABCD-2345"
        inputClass="num text-xl tracking-widest"
        error={short ? "A code has 8 letters and numbers." : error}
        hint="It is under the square code on the host’s screen."
      />
      <Button type="submit" kind="line" className="justify-self-start" disabled={busy}>
        Join
        <ArrowRight />
      </Button>
    </form>
  );
}

function Invite({ code, title, children }: { code: string; title: string; children: string }) {
  const [copied, flash] = useFlash();
  const link = joinLink(code);
  const copy = () => navigator.clipboard.writeText(link).then(flash, () => toast.error("Could not copy", link));
  return (
    <div className="panel p-5 sm:p-6">
      <h2 className="display-3">{title}</h2>
      <p className="mt-1 text-soft">{children}</p>
      <Qr
        text={link}
        label={`Square code that opens ${link}`}
        className="mt-4 h-auto w-full rounded-lg border border-line"
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3">
        <p className="num text-[1.5rem] font-bold tracking-wide">{spoken(code)}</p>
        <Button kind="quiet" size="sm" onClick={() => void copy()}>
          {copied ? (
            <>
              <Check />
              Copied
            </>
          ) : (
            <>
              <Copy />
              Copy link
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

const ATTACKS: { id: string; text: string; guestOnly?: boolean }[] = [
  { id: "table", text: "Read everyone’s demands straight from the database" },
  { id: "promote", text: "Make myself an admin" },
  { id: "neighbour", text: "Open somebody else’s session" },
  { id: "award", text: "Accept a bid without being the host", guestOnly: true },
  { id: "ceiling", text: "Bid ₹5,000 against an ₹800 ceiling" },
  { id: "negative", text: "Bid minus one rupee" },
  { id: "closed", text: "Bid on an order that has closed" },
  { id: "price", text: "Pay for the hoodie at a price I choose, ₹1" },
  { id: "inject", text: "Hide a database command in a request" },
];
type Outcome = { status: number; message: string; refused: boolean } | "busy" | "silent";

/** Sends requests that skip every check in the page, and prints what the server says. */
function Attacks({ admin }: { admin: boolean }) {
  const list = ATTACKS.filter((a) => !(a.guestOnly && admin));
  const [got, setGot] = useState<Record<string, Outcome>>({});
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setGot({});
    for (const a of list) {
      setGot((g) => ({ ...g, [a.id]: "busy" }));
      const r = await probe(a.id).catch((): Outcome => "silent");
      setGot((g) => ({ ...g, [a.id]: r }));
    }
    setBusy(false);
  };
  const done = list.map((a) => got[a.id]).filter((r) => typeof r === "object"),
    held = done.filter((r) => r.refused).length;
  return (
    <div>
      <Button onClick={() => void run()} disabled={busy}>
        <ShieldAlert />
        {busy ? "Sending" : `Send all ${list.length}`}
      </Button>
      <table className="sheet-table mt-5">
        <caption className="sr-only">Forbidden requests and the server’s answers</caption>
        <thead>
          <tr>
            <th scope="col" className="w-1/2">
              The request
            </th>
            <th scope="col">What the server said</th>
          </tr>
        </thead>
        <tbody>
          {list.map((a) => {
            const r = got[a.id];
            return (
              <tr key={a.id}>
                <td>{a.text}</td>
                <td>
                  {!r ? (
                    <span className="text-soft">Not sent yet</span>
                  ) : r === "busy" ? (
                    <span className="text-soft">Waiting</span>
                  ) : r === "silent" ? (
                    <span className="text-warn">No answer. Check the connection.</span>
                  ) : (
                    <>
                      <span className={cn("stamped font-semibold", r.refused ? "text-good" : "text-bad")}>
                        {r.refused ? "Refused" : "Accepted"}, <span className="num">{r.status}</span>
                      </span>
                      <span className="enter block text-[0.9375rem] leading-snug text-soft">{r.message}</span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p role="status" className="mt-3 font-semibold">
        {!busy &&
          done.length === list.length &&
          (held === list.length
            ? `All ${held} refused.`
            : `${held} of ${list.length} refused. That is a bug, please report it.`)}
      </p>
    </div>
  );
}

function Running({ live }: { live: LiveInfo }) {
  const go = useNavigate();
  const maker = useStore((s) => s.makers.find((m) => m.id === s.makerId));
  const { seat, codes, people } = live;
  const leave = async () => {
    await leaveSession();
    toast.info("You left the session", "This is the demo on your own device again.");
    void go("/live");
  };
  return (
    <div className="sheet-w pb-16">
      <PageHead
        title={codes ? "Scan to join" : "You are in a shared session"}
        actions={
          <>
            {seat.admin && (
              <Button kind="line" onClick={() => void resetDemo()}>
                <Reset />
                Reset for everyone
              </Button>
            )}
            <Button kind="quiet" onClick={() => void leave()}>
              <SignOut />
              Leave
            </Button>
          </>
        }
      >
        {codes ? (
          "Point a phone camera at a square. Everyone who joins sees the same buyers and the same bids, and every change shows up on every screen."
        ) : seat.maker ? (
          <>
            You are {maker?.name} of {maker?.city}, a manufacturer invented for this demo. Place a bid and watch it land
            on the host’s screen.
          </>
        ) : (
          "You are a buyer. Join a pool and watch the count go up on the host’s screen."
        )}
      </PageHead>
      <div className="panel flex flex-wrap items-center gap-x-8 gap-y-1.5 px-5 py-3.5 sm:px-6">
        <p>
          <Tally className="text-xl font-bold">{formatNum(people)}</Tally> {people === 1 ? "person" : "people"} here
        </p>
        <LinkStatus />
        <p className="text-[0.9375rem] text-soft">Deleted 24 hours after it was opened</p>
      </div>
      {codes ? (
        <div
          ref={whenSeen}
          className="part mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-[19rem_19rem_minmax(0,1fr)]"
        >
          <Invite code={codes.buyer} title="As a buyer">
            Post a demand, join a pool, pay.
          </Invite>
          <Invite code={codes.maker} title="As a manufacturer">
            Bid against the simulated rivals.
          </Invite>
          <div className="px-1 sm:max-lg:col-span-2 lg:py-5 lg:pl-5">
            <h2 className="display-3">Try this</h2>
            <ol className="mt-3 list-decimal space-y-2.5 pl-5 marker:font-semibold">
              <li>Open the hoodie order on this screen.</li>
              <li>On a phone, join as a manufacturer and bid ₹600 with 12-day delivery.</li>
              <li>The bid takes first place here, and nobody pressed refresh.</li>
              <li>On another phone, join as a buyer and confirm. The count goes from 500 to 501.</li>
              <li>Accept the winning bid here. Every phone hears about it.</li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <ButtonLink to="/pools/vit-hoodie">Open the hoodie order</ButtonLink>
              <ButtonLink to="/admin" kind="line">
                Admin
              </ButtonLink>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-2.5">
          <ButtonLink to={seat.maker ? "/maker" : "/pools/vit-hoodie"} size="lg">
            {seat.maker ? "Place a bid" : "Open the hoodie order"}
          </ButtonLink>
        </div>
      )}
      <Section
        title="Try to break it"
        note="These requests skip this page and go straight to the server, the way an attacker would send them. The replies are the server’s own words."
      >
        <Attacks admin={seat.admin} />
      </Section>
    </div>
  );
}

export default function Live() {
  const session = useSession(),
    live = useStore((s) => s.live);
  const go = useNavigate();
  const [error, setError] = useState<string | null>(null);
  if (live) return <Running live={live} />;
  if (session.kind === "on")
    return (
      <div className="sheet-w min-h-[60vh] pb-16">
        <PageHead title="Your session is waiting">End the guided demo to go back to it.</PageHead>
      </div>
    );
  const start = async () => {
    setError(null);
    try {
      await openSession();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="sheet-w pb-16">
      <PageHead title="One order, every phone in the room">
        Start a shared session and people can join it by scanning a code. A bid placed on a phone moves the ranking on
        this screen.
      </PageHead>
      <div ref={whenSeen} className="part grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2">
        <section aria-labelledby="host" className="panel p-5 sm:p-8">
          <span className="mb-5 grid size-16 place-items-center rounded-full bg-tint text-[2.1rem]">
            <QrCode />
          </span>
          <h2 id="host" className="display-3">
            Host a session
          </h2>
          <ul className="mb-6 mt-3 max-w-[52ch] list-disc space-y-1.5 pl-5 text-soft marker:text-edge">
            <li>It is a separate copy of the demo. The one on this device stays as it is.</li>
            <li>People join as guests. We ask for no name, email or phone number.</li>
            <li>It is deleted after 24 hours, with everything in it.</li>
          </ul>
          {session.kind === "opening" ? (
            <Opening label="Asking the server for a session" />
          ) : (
            <Button size="lg" onClick={() => void start()}>
              Start a shared session
            </Button>
          )}
          {error && (
            <div className="mt-5">
              <Problem title="Could not start a session">{error}</Problem>
            </div>
          )}
        </section>
        <section aria-labelledby="code" className="panel p-5 sm:p-8">
          <span className="mb-5 grid size-16 place-items-center rounded-full bg-tint text-[2.1rem]">
            <Phone />
          </span>
          <h2 id="code" className="display-3 mb-4">
            Join with a code
          </h2>
          <CodeForm onCode={(c) => void go(`/join/${c}`)} busy={session.kind === "opening"} />
        </section>
      </div>
    </div>
  );
}
