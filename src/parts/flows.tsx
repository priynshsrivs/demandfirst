import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, MessageSquareText } from "lucide-react";
import { sizesOf, withSize } from "@/data/order-sheet";
import { PLACE_NAMES, type PlaceName } from "@/data/places";
import { allIn, DEPOSIT, feeOn, maxBid, paise } from "@/data/pricing";
import { rankedOf } from "@/data/rules";
import { FLAG_TEXT } from "@/data/risk";
import { api, store, useStore } from "@/data/store";
import type { Membership, Pool, Receipt } from "@/data/types";
import { formatINR } from "@/lib/utils";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Choice, Input, Select } from "@/ui/Field";
import { toast } from "@/ui/toast";

const DEMO_NUMBER = "98765 43210";

/** Prove there is one real person behind a sign-up. Nothing is really sent or charged. */
export function VerifyDialog({
  onClose,
  onDone,
  onSkip,
}: {
  onClose: () => void;
  onDone: () => void;
  onSkip?: () => void;
}) {
  const [via, setVia] = useState<"otp" | "deposit">("otp");
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<{ code: string; end: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      setSent(await api.sendCode(phone));
      setPhone("");
      setCode("");
    });
  };
  const confirm = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      await api.confirmCode(code);
      onDone();
    });
  };
  return (
    <Dialog
      title="Confirm it is really you"
      intro="Manufacturers only see demand from confirmed buyers. One person counts once."
      onClose={onClose}
    >
      <Choice
        legend="How to confirm"
        hideLegend
        value={via}
        onChange={(v) => {
          setVia(v);
          setError(null);
        }}
        options={[
          { value: "otp", label: "Text message code" },
          { value: "deposit", label: `${formatINR(DEPOSIT)} commitment` },
        ]}
      />
      {via === "otp" ? (
        sent ? (
          <form onSubmit={confirm} className="mt-5 space-y-4" noValidate>
            <div role="status" className="flex gap-3 border-l-[3px] border-accent bg-tint px-4 py-3 text-[0.9375rem]">
              <MessageSquareText className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
              <p>
                <span className="block text-sm text-soft">Simulated text message to the number ending {sent.end}</span>
                Your DemandFirst code is <span className="num text-xl font-bold">{sent.code}</span>
              </p>
            </div>
            <Input
              label="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              error={error}
              inputClass="num text-xl tracking-widest"
              autoFocus
            />
            <div className="flex flex-wrap gap-2.5">
              <Button type="submit" disabled={busy}>
                Confirm
              </Button>
              <Button
                kind="quiet"
                onClick={() => {
                  setSent(null);
                  setError(null);
                }}
              >
                Use another number
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={send} className="mt-5 space-y-4" noValidate>
            <Input
              label="Mobile number"
              prefix="+91"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="off"
              placeholder={DEMO_NUMBER}
              error={error}
              hint="We keep the last two digits and drop the rest. No real message is sent."
            />
            <div className="flex flex-wrap gap-2.5">
              <Button type="submit" disabled={busy}>
                Send code
              </Button>
              <Button kind="line" onClick={() => setPhone(DEMO_NUMBER)}>
                Use a demo number
              </Button>
            </div>
          </form>
        )
      ) : (
        <div className="mt-5 space-y-4">
          <p className="text-[0.9375rem]">
            Set aside {formatINR(DEPOSIT)} to show you are serious. It comes back when you pay for the order, or if no
            bid is accepted.
          </p>
          <p className="text-sm text-soft">Simulated. No card, no UPI and no money moves.</p>
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          <Button
            disabled={busy}
            onClick={() =>
              void attempt(async () => {
                await api.payDeposit();
                onDone();
              })
            }
          >
            Commit {formatINR(DEPOSIT)}, simulated
          </Button>
        </div>
      )}
      {onSkip && (
        <p className="mt-6 border-t border-line pt-4 text-sm text-soft">
          Not now?{" "}
          <button type="button" className="link" onClick={onSkip}>
            Join without confirming
          </button>
          . You will be listed, but not counted.
        </p>
      )}
    </Dialog>
  );
}

/** Joining a pool, asking for confirmation first when it is needed. */
export function useJoin() {
  const [waiting, setWaiting] = useState<{ poolId: string; demandId: string } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const finish = useCallback(async (poolId: string, demandId: string) => {
    try {
      await api.join(poolId, demandId);
      const s = store.get(),
        m = s.memberships.find((x) => x.poolId === poolId),
        pool = s.pools.find((p) => p.id === poolId)!;
      if (m?.standing === "verified")
        toast.success(`You are in: ${pool.title}`, "You pay nothing until a bid is accepted.");
      else toast.info("Listed, not counted", m ? `${FLAG_TEXT[m.standing]}.` : undefined);
    } catch (e) {
      toast.error("Could not join", (e as Error).message);
    }
  }, []);
  const join = useCallback(
    (poolId: string, demandId: string) => {
      if (store.get().you.via) void finish(poolId, demandId);
      else setWaiting({ poolId, demandId });
    },
    [finish],
  );
  const dialog = waiting ? (
    <VerifyDialog
      onClose={() => setWaiting(null)}
      onDone={() => {
        const w = waiting;
        setWaiting(null);
        void finish(w.poolId, w.demandId);
      }}
      onSkip={() => {
        const w = waiting;
        setWaiting(null);
        void finish(w.poolId, w.demandId);
      }}
    />
  ) : verifying ? (
    <VerifyDialog
      onClose={() => setVerifying(false)}
      onDone={() => {
        setVerifying(false);
        toast.success("Confirmed", "Your sign-ups now count.");
      }}
    />
  ) : null;
  return { join, verify: () => setVerifying(true), dialog };
}

/** Clothes are cut by size, so nobody joins a clothing order without one. */
export function SizeSelect({
  poolId,
  value,
  onChange,
  error,
  className,
}: {
  poolId: string;
  value: string;
  onChange: (size: string) => void;
  error?: string | null;
  className?: string;
}) {
  return (
    <Select label="Size" value={value} onChange={(e) => onChange(e.target.value)} error={error} className={className}>
      <option value="" disabled>
        Choose
      </option>
      {sizesOf(poolId)?.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </Select>
  );
}

/** Join straight from a pool's page, without writing a sentence first. */
export function JoinDialog({
  pool,
  onClose,
  onReady,
}: {
  pool: Pool;
  onClose: () => void;
  onReady: (demandId: string) => void;
}) {
  const [limit, setLimit] = useState(String(pool.ceiling));
  const [qty, setQty] = useState("1");
  const [place, setPlace] = useState<PlaceName>("VIT Vellore");
  const [size, setSize] = useState("");
  const [errors, setErrors] = useState<{ limit?: string; size?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const best = useStore((s) => rankedOf(s, pool.id)[0]);
  const sized = !!sizesOf(pool.id);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sized && !size) return setErrors({ size: "Choose a size." });
    try {
      const d = await api.postDemand({
        text: sized ? withSize(pool.title, size) : pool.title,
        limit: Number(limit),
        qty: Number(qty),
        place,
      });
      onReady(d.id);
    } catch (x) {
      setErrors({ limit: (x as Error).message });
    }
  };
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);
  return (
    <Dialog
      title={`Join: ${pool.title}`}
      intro="Say the most you would pay. If the accepted bid comes in above it, you are released and owe nothing."
      onClose={onClose}
    >
      <form ref={form} onSubmit={(e) => void submit(e)} className="grid grid-cols-2 gap-4" noValidate>
        <Input
          label={`Most you would pay per ${pool.unit}`}
          prefix="₹"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          inputMode="numeric"
          error={errors.limit}
          hint={best ? `Buyers pay ${formatINR(allIn(best.quote.price))} at the best bid so far.` : "Fee included."}
          className="col-span-2"
        />
        {sized && (
          <SizeSelect
            poolId={pool.id}
            value={size}
            onChange={(s) => {
              setSize(s);
              setErrors({});
            }}
            error={errors.size}
          />
        )}
        <Select label="Quantity" value={qty} onChange={(e) => setQty(e.target.value)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Select>
        <Select
          label="Deliver to"
          value={place}
          onChange={(e) => setPlace(e.target.value as PlaceName)}
          className={sized ? "col-span-2" : undefined}
        >
          {PLACE_NAMES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
        <Button type="submit" className="col-span-2">
          Continue
        </Button>
      </form>
    </Dialog>
  );
}

function Lines({ rows, total, label }: { rows: [ReactNode, string][]; total: string; label: string }) {
  return (
    <table className="w-full text-[0.9375rem]">
      <caption className="sr-only">{label}</caption>
      <tbody>
        {rows.map(([k, v], i) => (
          <tr key={i}>
            <th scope="row" className="py-1.5 pr-4 text-left font-normal text-soft">
              {k}
            </th>
            <td className="num py-1.5 text-right text-lg">{v}</td>
          </tr>
        ))}
        <tr className="border-t border-ink">
          <th scope="row" className="pt-2.5 text-left align-bottom font-semibold">
            Total
          </th>
          <td className="num pt-2.5 text-right text-3xl font-bold leading-none text-accent">{total}</td>
        </tr>
      </tbody>
    </table>
  );
}

export function PayDialog({ pool, m, onClose }: { pool: Pool; m: Membership; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const price = pool.award!.price,
    goods = paise(price * m.qty),
    fee = paise(feeOn(price) * m.qty);
  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.pay(pool.id);
      toast.success(`Paid ${formatINR(r.total)}, simulated`, `Receipt ${r.ref}`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog title="Pay for your order" intro={pool.title} onClose={onClose} width="27rem">
      <Lines
        label="What you pay"
        total={formatINR(goods + fee)}
        rows={[
          [`${m.qty} × ${formatINR(price)} to the manufacturer`, formatINR(goods)],
          ["DemandFirst fee, 5%", formatINR(fee)],
          ["Delivery to campus", "included"],
        ]}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
      <Button size="lg" className="mt-6 w-full" disabled={busy} onClick={() => void pay()}>
        Pay {formatINR(goods + fee)}, simulated
      </Button>
      <p className="mt-3 text-sm text-soft">This is a demo. No payment provider is connected and no money moves.</p>
    </Dialog>
  );
}

export function ReceiptView({ receipt, deposit }: { receipt: Receipt; deposit: boolean }) {
  return (
    <div className="max-w-md border border-edge bg-surface px-5 pb-4 pt-4">
      <p className="mb-2 flex items-baseline justify-between gap-3 text-sm">
        <span className="flex items-baseline gap-1.5 font-medium text-good">
          <Check className="size-4 self-center" aria-hidden />
          Paid, simulated
        </span>
        <span className="num text-soft">{receipt.ref}</span>
      </p>
      <Lines
        label={`Receipt ${receipt.ref}`}
        total={formatINR(receipt.total)}
        rows={[
          [`${receipt.qty} × ${formatINR(receipt.unitPrice)} to the manufacturer`, formatINR(receipt.goods)],
          ["DemandFirst fee, 5%", formatINR(receipt.fee)],
        ]}
      />
      {deposit && <p className="mt-3 text-sm text-soft">Your {formatINR(DEPOSIT)} commitment is returned.</p>}
    </div>
  );
}
export const ceilingNote = (p: Pool) =>
  `The highest bid that fits is ${formatINR(maxBid(p.ceiling))}, because buyers also pay the 5% fee.`;
