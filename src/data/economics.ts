// What one accepted order leaves for DemandFirst. Every input is an assumption
// the reader can change on the Business page; tax treatment is our reading, not advice.
export interface Assumptions {
  units: number;
  /** accepted bid per unit, before the fee */
  price: number;
  /** percentages, as people type them */
  fee: number;
  gateway: number;
  refunds: number;
  reserve: number;
  /** rupees per buyer */
  messages: number;
}
export const DEFAULTS: Assumptions = {
  units: 500,
  price: 610,
  fee: 5,
  gateway: 2,
  refunds: 3,
  reserve: 1,
  messages: 0.6,
};
export const GST = 0.18;

export function economics(a: Assumptions) {
  const goods = a.units * a.price;
  const fee = (goods * a.fee) / 100;
  const collected = goods + fee;
  const gst = fee - fee / (1 + GST);
  const refunds = ((fee - gst) * a.refunds) / 100;
  // Charged on everything collected, and not given back when an order is refunded.
  const gateway = (collected * a.gateway) / 100;
  const reserve = (goods * a.reserve) / 100;
  const messages = a.units * a.messages;
  const left = fee - gst - refunds - gateway - reserve - messages;
  // Contribution is linear in the fee, so the break-even fee has a closed form.
  const perPoint = goods * ((1 - a.refunds / 100) / (1 + GST) - a.gateway / 100);
  const breakEven = perPoint > 0 ? (100 * ((goods * a.gateway) / 100 + reserve + messages)) / perPoint : null;
  return {
    goods,
    fee,
    collected,
    gst,
    refunds,
    gateway,
    reserve,
    messages,
    left,
    share: goods ? left / goods : 0,
    breakEven,
  };
}
