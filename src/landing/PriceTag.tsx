import { COSTS } from "./art";

/** What ₹640.50 is made of, down to the last rupee. */
export function PriceTag() {
  return (
    <div className="paper rounded-xl p-4 shadow-lift sm:p-5">
      <table className="w-full text-[0.9375rem] leading-tight">
        <caption className="sr-only">Illustrative cost sheet for one hoodie</caption>
        <tbody>
          {COSTS.map((c) => (
            <tr key={c.id}>
              <th scope="row" className="py-[0.3rem] pr-3 text-left font-normal text-soft">
                {c.name}
              </th>
              <td className="num py-[0.3rem] text-right">₹{c.cost}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="border-t border-line pb-1 pt-2.5 text-left font-semibold">
              Winning bid
            </th>
            <td className="num border-t border-line pb-1 pt-2.5 text-right text-lg">₹610</td>
          </tr>
          <tr>
            <th scope="row" className="pb-3 pt-1 text-left font-semibold">
              DemandFirst fee, 5%
            </th>
            <td className="num pb-3 pt-1 text-right text-lg">₹30.50</td>
          </tr>
          <tr className="bg-accent text-on-accent">
            <th scope="row" className="rounded-l-lg py-3.5 pl-4 text-left text-base font-semibold">
              You pay
            </th>
            <td className="num rounded-r-lg py-3.5 pr-4 text-right text-[1.75rem] font-bold leading-none">₹640.50</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
