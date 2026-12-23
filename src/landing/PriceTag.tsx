import { COSTS } from "./art";

/** The itemised price, printed like a garment's swing tag. */
export function PriceTag() {
  return (
    <div className="border border-ink bg-surface px-4 pb-4 pt-3.5 sm:px-5">
      <span aria-hidden className="mx-auto mb-3 block size-3.5 rounded-full border border-ink bg-bg max-sm:hidden" />
      <table className="w-full text-[0.875rem] leading-tight sm:text-[0.9375rem]">
        <caption className="sr-only">Illustrative cost sheet for one hoodie</caption>
        <tbody>
          {COSTS.map((c) => (
            <tr key={c.id}>
              <th scope="row" className="py-[0.28rem] pr-3 text-left font-normal text-soft">
                {c.name}
              </th>
              <td className="num py-[0.28rem] text-right text-base">₹{c.cost}</td>
            </tr>
          ))}
          <tr className="border-t border-edge">
            <th scope="row" className="pt-2 text-left font-semibold">
              Winning bid
            </th>
            <td className="num pt-2 text-right text-lg">₹610</td>
          </tr>
          <tr>
            <th scope="row" className="pb-2 pt-1 text-left font-semibold">
              DemandFirst fee, 5%
            </th>
            <td className="num pb-2 pt-1 text-right text-lg">₹30.50</td>
          </tr>
          <tr className="border-t-2 border-ink">
            <th scope="row" className="pt-2.5 text-left align-bottom font-semibold">
              You pay
            </th>
            <td className="num pt-2.5 text-right text-[2.1rem] font-extrabold leading-none text-accent">₹640.50</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
