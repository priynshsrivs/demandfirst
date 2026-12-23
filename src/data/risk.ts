// The two rules that keep a sign-up out of the count. Deliberately simple enough
// to explain in one sentence each; docs/LIMITATIONS.md says what they miss.

export type Standing = "verified" | "unverified" | "repeated-phone" | "limit-too-low";

/** A limit under half of the cheapest price in the guide cannot be a serious order. */
export const tooLow = (limit: number, guideFloor: number) => limit < guideFloor * 0.5;

/**
 * Decide the standing of every sign-up in one pool, oldest first.
 * `phone` is an opaque id (a keyed hash on the server); 0 means none given.
 */
export function judge(
  signups: { phone: number | string; limit: number; verified: boolean }[],
  guideFloor: number,
): Standing[] {
  const seen = new Set<number | string>();
  return signups.map((s) => {
    if (!s.verified) return "unverified";
    if (seen.has(s.phone)) return "repeated-phone";
    seen.add(s.phone);
    return tooLow(s.limit, guideFloor) ? "limit-too-low" : "verified";
  });
}

export const FLAG_TEXT: Record<Exclude<Standing, "verified">, string> = {
  unverified: "Phone not confirmed",
  "repeated-phone": "Same phone already in this pool",
  "limit-too-low": "Price limit below half of the guide price",
};
