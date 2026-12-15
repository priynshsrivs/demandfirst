import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, MessageSquareText, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { actions, awardedQuote, useStore } from "@/data/store";
import { COMMISSION_RATE, DEPOSIT_AMOUNT } from "@/data/types";
import { formatINR } from "@/lib/utils";

export function VerifyDialog({ open, onOpenChange, onVerified }: { open: boolean; onOpenChange: (o: boolean) => void; onVerified: () => void }) {
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) { setSent(null); setCode(""); setError(null); setBusy(false); }
  }, [open]);

  const send = () => {
    const digits = phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) { setError("Enter a valid 10-digit Indian mobile number."); return; }
    setError(null);
    const c = actions.sendOtp(digits);
    setSent(c);
    toast("Demo SMS", { description: `Your DemandFirst code is ${c}`, icon: <MessageSquareText className="size-4" /> });
  };
  const verify = () => {
    if (!actions.verifyOtp(code)) { setError("That code does not match. Check the demo SMS above."); return; }
    toast.success("Phone verified", { description: "Your demand now counts toward the pool." });
    onVerified();
  };
  const deposit = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 700));
    actions.payDeposit();
    toast.success(`${formatINR(DEPOSIT_AMOUNT)} commitment placed`, { description: "Refunded in full on delivery, or if the pool does not go ahead." });
    onVerified();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-primary" aria-hidden />Verify your demand</DialogTitle>
          <DialogDescription>Manufacturers only bid on pools of real buyers. Pick one check, once. Nothing is charged for the product until a quote is accepted.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="otp">
          <TabsList className="w-full">
            <TabsTrigger value="otp" className="flex-1"><Smartphone aria-hidden />Phone OTP</TabsTrigger>
            <TabsTrigger value="deposit" className="flex-1"><Wallet aria-hidden />{formatINR(DEPOSIT_AMOUNT)} commitment</TabsTrigger>
          </TabsList>
          <TabsContent value="otp" className="space-y-3">
            {!sent ? (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Mobile number</Label>
                  <div className="flex gap-2">
                    <span className="grid h-10 place-items-center rounded-lg border bg-muted px-3 text-sm text-muted-foreground">+91</span>
                    <Input id="phone" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!error} aria-describedby={error ? "verify-error" : undefined} />
                  </div>
                </div>
                <Button type="submit" className="w-full">Send code</Button>
              </form>
            ) : (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); verify(); }}>
                <div role="status" className="rounded-lg border bg-muted/60 p-3 text-sm">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><MessageSquareText className="size-3.5" aria-hidden />Demo SMS (no SMS gateway in this build)</div>
                  <div className="mt-1">Your DemandFirst code is <span className="font-mono text-base font-semibold tracking-widest">{sent}</span></div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="otp">6-digit code</Label>
                  <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-invalid={!!error} aria-describedby={error ? "verify-error" : undefined} autoFocus />
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setSent(null)}>Change number</Button>
                  <Button type="submit" className="flex-1" disabled={code.length !== 6}>Verify and continue</Button>
                </div>
              </form>
            )}
          </TabsContent>
          <TabsContent value="deposit" className="space-y-3">
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />Held in escrow, not a payment for the product.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />Refunded in full on delivery or if the pool fails to reach target.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />Forfeited only if you back out after a quote you agreed to is accepted.</li>
            </ul>
            <Button className="w-full" onClick={deposit} disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}Place {formatINR(DEPOSIT_AMOUNT)} commitment (demo, no real charge)</Button>
          </TabsContent>
        </Tabs>
        {error && <p id="verify-error" role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

export function CheckoutDialog({ poolId, open, onOpenChange }: { poolId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const pool = useStore((s) => s.pools.find((p) => p.id === poolId));
  const membership = useStore((s) => s.memberships.find((m) => m.poolId === poolId));
  const quote = useStore((s) => (pool ? awardedQuote(s, pool) : null));
  const maker = useStore((s) => (quote ? s.makers.find((m) => m.id === quote.makerId) : null));
  const [busy, setBusy] = useState(false);
  if (!pool || !membership || !quote || !maker) return null;
  const units = membership.units;
  const subtotal = quote.price * units;
  const fee = Math.round(quote.price * COMMISSION_RATE * units * 100) / 100;
  const total = subtotal + fee;
  const saved = (pool.maxPrice - quote.price) * units - fee;
  const paid = membership.paid;

  const pay = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 900));
    try {
      const p = actions.pay(poolId);
      toast.success("Payment confirmed", { description: `Receipt ${p.ref}. ${maker.name} starts production when the batch is funded.` });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{paid ? "Payment receipt" : "Checkout"}</DialogTitle>
          <DialogDescription>{pool.title} · made by {maker.name}, {maker.city} · delivery in {quote.deliveryDays} days</DialogDescription>
        </DialogHeader>
        <dl className="space-y-2 rounded-lg border p-4 text-sm" data-tour="checkout-breakdown">
          <div className="flex justify-between"><dt className="text-muted-foreground">Winning quote × {units}</dt><dd className="tabular">{formatINR(quote.price)} × {units} = {formatINR(subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Platform fee (5% commission)</dt><dd className="tabular">{formatINR(fee)}</dd></div>
          <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular">{formatINR(total)}</dd></div>
          <div className="flex justify-between text-xs text-success"><dt>You save vs your {formatINR(pool.maxPrice)} ceiling, after fees</dt><dd className="tabular">{formatINR(saved)}</dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">The fee is shown before you pay and is the only margin DemandFirst takes from buyers. Funds are held in escrow and released to the manufacturer on delivery.</p>
        {paid ? (
          <div role="status" className="flex items-center gap-2 rounded-lg bg-success/10 p-3 text-sm text-success"><CheckCircle2 className="size-4" aria-hidden />Paid {formatINR(paid.total)} · receipt {paid.ref}</div>
        ) : (
          <Button size="lg" onClick={pay} disabled={busy} className="w-full">{busy && <Loader2 className="animate-spin" aria-hidden />}Pay {formatINR(total)} (demo payment)</Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
