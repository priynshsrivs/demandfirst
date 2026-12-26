/** Writes down everything that moves the page, for a fault that shows up once in a hundred visits. Runs inside the page. */
export function record() {
  const log: string[] = Object.assign(window, { moves: [] as string[] }).moves;
  const note = (s: string) => log.push(`${Math.round(performance.now())} ms: ${s}, at ${Math.round(scrollY)}`);
  const real = window.scrollTo.bind(window) as (...a: unknown[]) => void;
  window.scrollTo = (...a: unknown[]) => {
    note(`scrollTo ${JSON.stringify(a)}`);
    real(...a);
  };
  addEventListener("scroll", () => note("scroll"), { passive: true });
  addEventListener("popstate", () => note(`popstate ${location.hash}, restoration ${history.scrollRestoration}`), true);
  let height = 0;
  const watch = () => {
    const now = document.documentElement.scrollHeight;
    if (now !== height) note(`height ${height} to ${now}`);
    height = now;
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}
/** The last things that happened. Runs inside the page. */
export const moves = () => (window as unknown as { moves?: string[] }).moves?.slice(-45).join("\n  ") ?? "nothing";
