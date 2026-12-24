import { useState, type ReactNode } from "react";
import { DEFAULTS, economics, type Assumptions } from "@/data/economics";
import { COSTS } from "@/landing/art";
import { cn, formatINR, formatNum } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Input } from "@/ui/Field";
import { Bag, Factory, People, Reset, Truck, type Icon } from "@/ui/icons";
import { PageHead, Pair, Section, Tally } from "@/ui/bits";

const FIELDS: [keyof Assumptions, string, ReactNode, number][] = [
  ["units", "Buyers in the order", "", 100_000],
  ["price", "Winning bid, ₹ each", "", 100_000],
  ["fee", "Our fee, %", "Added to the bid", 30],
  [
    "gateway",
    "Payment provider, %",
    <>
      <a className="link" href="https://razorpay.com/pricing">
        Razorpay lists 2%
      </a>
      , plus GST
    </>,
    10,
  ],
  ["refunds", "Orders refunded, %", "Our guess", 100],
  ["reserve", "Dispute reserve, %", "Our guess", 20],
  ["messages", "Text messages, ₹ per buyer", "Our guess: 3 at ₹0.20", 100],
  ["monthly", "Running costs, ₹ a month", "Our guess: two people", 10_000_000],
];
const FREIGHT = COSTS.find((c) => c.id === "freight")!.cost;

function Calculator() {
  const [raw, setRaw] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, String(v)])),
  );
  const bad = (k: string, max: number) => {
    const n = Number(raw[k]);
    return raw[k].trim() === "" || !Number.isFinite(n) || n < 0 || n > max;
  };
  const a = Object.fromEntries(
    FIELDS.map(([k, , , max]) => [k, bad(k, max) ? DEFAULTS[k] : Number(raw[k])]),
  ) as unknown as Assumptions;
  const e = economics(a),
    rupee = (n: number) => formatINR(Math.round(n));
  const rows: [string, number, string][] = [
    ["Fee buyers pay us", e.fee, `${a.fee}% of ${rupee(e.goods)}`],
    ["GST inside that fee", -e.gst, "18%, treated as included in the fee"],
    [
      "Payment provider",
      -e.gateway,
      `${a.gateway}% of all ${rupee(e.collected)} collected. We assume the GST on this charge is claimed back`,
    ],
    ["Disputes and remakes", -e.reserve, `${a.reserve}% of the goods`],
    ["Refunded orders", -e.refunds, "We lose the fee, and the provider keeps its charge"],
    ["Text messages", -e.messages, "Codes and updates"],
  ];
  return (
    <div className="cascade grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="panel h-fit p-5 sm:p-7">
        <div className="grid grid-cols-2 gap-x-4 gap-y-5">
          {FIELDS.map(([k, label, hint, max]) => (
            <Input
              key={k}
              label={label}
              hint={hint || undefined}
              error={bad(k, max) ? `0 to ${formatNum(max)}` : null}
              value={raw[k]}
              onChange={(x) => setRaw({ ...raw, [k]: x.target.value })}
              inputMode="decimal"
              inputClass="num text-lg"
            />
          ))}
        </div>
        <Button
          kind="quiet"
          size="sm"
          className="-ml-3 mt-4"
          onClick={() => setRaw(Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, String(v)])))}
        >
          <Reset />
          Back to our numbers
        </Button>
      </div>
      <div aria-live="polite" className="panel p-5 sm:p-7">
        <table className="sheet-table">
          <caption className="sr-only">What one order leaves for DemandFirst</caption>
          <tbody>
            {rows.map(([k, v, why]) => (
              <tr key={k}>
                <th scope="row">
                  <span className="font-medium">{k}</span>
                  <span className="block text-[0.9375rem] leading-snug text-soft">{why}</span>
                </th>
                <td className="r num whitespace-nowrap text-xl">
                  {v < 0 ? "-" : ""}
                  {rupee(Math.abs(v))}
                </td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="pt-5! align-middle! font-semibold!">
                Left from this order
              </th>
              <td className="r pt-5!">
                <Tally
                  className={cn(
                    "origin-right whitespace-nowrap rounded-lg px-3 py-2 text-[1.9rem] font-bold leading-none",
                    e.left < 0 ? "bg-bad-tint text-bad" : "bg-accent text-on-accent",
                  )}
                >
                  {`${e.left < 0 ? "-" : ""}${rupee(Math.abs(e.left))}`}
                </Tally>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="mt-5 max-w-[60ch]">
          That is {(e.share * 100).toFixed(1)}% of the goods, before salaries, support and marketing.{" "}
          {e.breakEven !== null && <>The fee breaks even at {e.breakEven.toFixed(1)}%.</>}
        </p>
        <p className="mt-3 max-w-[60ch]">
          {e.ordersNeeded === null ? (
            "At these numbers every order loses money, so no number of them pays the running costs."
          ) : (
            <>
              Running costs of {rupee(a.monthly)} a month take{" "}
              <strong>
                {formatNum(e.ordersNeeded)} {e.ordersNeeded === 1 ? "order" : "orders"} like this every month
              </strong>
              , or {formatNum(e.ordersNeeded * a.units)} buyers.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export default function Pitch() {
  return (
    <div className="sheet-w pb-16">
      <PageHead
        title="We earn 5%, and only when an order happens"
        actions={
          <ButtonLink to="/pools/vit-hoodie" kind="line">
            See the hoodie order
          </ButtonLink>
        }
      >
        One revenue line. No listing fee, no subscription, no adverts. If no bid is accepted, nobody pays anything.
      </PageHead>
      <Section
        title="One order, worked out"
        tour="money"
        bare
        note="The hoodie order with every cost we know of. Change any number. Tax treatment is our reading and needs an accountant."
      >
        <Calculator />
        <div className="note mt-6">
          <Truck />
          <p className="max-w-[80ch]">
            <strong>Delivery is inside the bid.</strong> In our example sheet it is ₹{FREIGHT} of the ₹610, or{" "}
            {formatINR(FREIGHT * 500)} for 500 hoodies sent in bulk to campuses. The manufacturer pays it, so it is not
            missing from this table.
          </p>
        </div>
      </Section>
      <Section title="What we make of that" bare>
        <div className="max-w-[68ch] space-y-3">
          <p>
            The margin is thin. Payment charges fall on the whole order while our fee is only 5% of it, so they take the
            largest bite.
          </p>
          <p>
            Two things help: larger orders spread the fixed work, and a lower payment rate goes straight to the bottom
            line. Put 1% in the payment box to see how much.
          </p>
        </div>
      </Section>
      <Section
        title="Who it is for first"
        note="Campuses, because buyers are close together and already order in batches."
      >
        <ol className="max-w-4xl space-y-7">
          {(
            [
              [
                Bag,
                "Buyers",
                "Batches, clubs and hostels. Often one volunteer collects the money and carries the risk of ordering too many.",
              ],
              [
                Factory,
                "Manufacturers",
                "Small and mid-size units. They get an order with a real quantity and a price ceiling, pay us nothing, and can walk away until they bid.",
              ],
              [
                People,
                "After campuses",
                "Offices, housing societies and sports leagues have the same shape: many people nearby who want one thing.",
              ],
            ] satisfies [Icon, string, string][]
          ).map(([Picture, k, v]) => (
            <li key={k} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4">
              <span className="grid size-12 place-items-center rounded-full bg-tint text-[1.6rem]">
                <Picture />
              </span>
              <div>
                <h3 className="display-4">{k}</h3>
                <p className="mt-0.5 text-soft">{v}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="How big could it be" note="One official figure and three guesses.">
        <table className="sheet-table">
          <caption className="sr-only">Market estimate</caption>
          <tbody>
            {(
              [
                [
                  "Students in Indian higher education",
                  "4.33 crore",
                  <>
                    Government survey,{" "}
                    <a className="link" href="https://pib.gov.in/PressReleasePage.aspx?PRID=1999713">
                      AISHE 2021-22
                    </a>
                  </>,
                ],
                ["Share who join a group order in a year", "10%", "Our guess"],
                ["Orders each, per year", "2", "Our guess"],
                ["Average order", "₹500", "Our guess"],
                ["Orders in a year", "₹433 crore", "Multiplied out"],
                ["Our 5%", "₹21.7 crore", "Before every cost in the table above"],
              ] as const
            ).map(([k, v, s], i) => (
              <tr key={k}>
                <th scope="row" className={cn(i > 3 && "font-semibold!")}>
                  {k}
                  <span className="block text-[0.9375rem] font-normal text-soft">{s}</span>
                </th>
                <td className={cn("r num whitespace-nowrap text-xl", i > 3 && "font-bold")}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Pair>
        <Section title="Later, not in any number here">
          <ul className="list-disc space-y-2.5 pl-5 marker:text-edge">
            {[
              "Samples checked before the full batch is paid for",
              "Payments held by a licensed payment partner until delivery",
              "Repeat orders: the same batch, next year",
            ].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Section>
        <Section title="What is not solved yet">
          <ul className="list-disc space-y-2.5 pl-5 marker:text-edge">
            {[
              "No real manufacturer or buyer has used this. Every person, factory and order in the demo is made up.",
              "Quality disputes. A reserve pays for some remakes, but we have no inspection process.",
              "Buyers who confirm and then do not pay. Limits and commitments reduce it; the order size a factory sees should be cut to match real payment rates once we have them.",
              <>
                Payments are simulated. Collecting money on behalf of sellers is{" "}
                <a className="link" href="https://rbi.org.in/Scripts/BS_ViewMasterDirections.aspx?Id=12896">
                  a licensed business in India
                </a>
                , so we would work through a licensed payment aggregator.
              </>,
            ].map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </Section>
      </Pair>
    </div>
  );
}
