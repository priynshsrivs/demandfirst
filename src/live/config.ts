// The shared demo server. Both values are public by design: the key only lets a
// browser knock, and every rule is enforced behind the door (docs/SECURITY.md).
export const SERVER_URL = "https://aydnsljfuxpruspypmui.supabase.co";
export const SERVER_KEY = "sb_publishable_Us75WlC4uXrKAhDK7JUXFQ_wKZ2bBb3";

/** Where a scanned code leads. A phone cannot reach "localhost", so a laptop in development points it at the public site. */
export const PUBLIC_SITE = "https://priynshsrivs.github.io/demandfirst/";
export const joinLink = (code: string) => {
  const here = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? PUBLIC_SITE : location.origin + location.pathname;
  return `${here}#/join/${code}`;
};
/** ABCD-2345: easier to read out than eight characters in a row. */
export const spoken = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
