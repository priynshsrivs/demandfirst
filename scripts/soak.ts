// Looks for faults that show up once in a hundred visits. Needs a build in dist/.
//   node scripts/soak.ts demo|load [browser] [tabs] [seconds]
// "demo" walks the guided demo with a refresh, Back and Forward, and says what moved the page when a step is not in view.
// "load" opens pages over and over, and says which files were still on their way when one does not finish.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium, devices, firefox, webkit, type Page } from "@playwright/test";

const [what = "demo", name = "webkit", tabs = "6", seconds = "60"] = process.argv.slice(2);
const PORT = 4181,
  BASE = `http://localhost:${PORT}/demandfirst/`,
  until = Date.now() + Number(seconds) * 1000;
const server = spawn(process.execPath, ["scripts/serve.ts", String(PORT), "--headers"], {
  stdio: ["ignore", "pipe", "inherit"],
});
await once(server.stdout, "data");
const browser = await { chromium, firefox, webkit }[name as "webkit"].launch();
const visitor = () =>
  browser.newContext({
    ...devices["iPhone 15"],
    ...(name === "firefox" && { isMobile: undefined }),
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
const reports: string[] = [];
let visits = 0,
  faults = 0;

/** Writes down everything that moves the page. */
function record() {
  const log: string[] = Object.assign(window, { soak: [] as string[] }).soak;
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
/** The number of the step whose subject is in view, or where the subject is instead. */
function inView() {
  const bar = document.querySelector<HTMLElement>(".tour"),
    el = document.querySelector("[data-tour][data-spot]");
  if (!bar || !el) return "no step is marked";
  const step = /(\d+) of/.exec(bar.innerText)?.[1],
    r = el.getBoundingClientRect(),
    head = document.querySelector("header")!.getBoundingClientRect().bottom,
    foot = bar.getBoundingClientRect().top,
    end = scrollY + innerHeight > document.documentElement.scrollHeight - 2;
  return r.top > head - 2 && r.top < (end ? foot - 90 : head + 32) && r.bottom > head + 90
    ? `step ${step}`
    : `step ${step} is from ${Math.round(r.top)} to ${Math.round(r.bottom)}, the page at ${Math.round(scrollY)}`;
}
async function demo(page: Page) {
  await page.addInitScript(record);
  const shows = async (step: number, after: string) => {
    const from = Date.now();
    let got = "";
    while (Date.now() - from < 8000) {
      got = await page.evaluate(inView).catch(String);
      if (got === `step ${step}`) return;
      await page.waitForTimeout(80);
    }
    faults++;
    const log = await page.evaluate(() => (window as unknown as { soak: string[] }).soak.slice(-45));
    reports.push(`After ${after}: ${got}\n  ${log.join("\n  ")}`);
  };
  await page.goto(`${BASE}#/pools`);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Run the demo" }).click();
  const bar = page.getByRole("region", { name: "Guided demo" });
  for (let i = 1; i < 6; i++) {
    await shows(i, `step ${i}`);
    await bar.getByRole("button", { name: "Next" }).click();
  }
  await shows(6, "step 6");
  await page.reload();
  await shows(6, "a refresh");
  await bar.getByRole("button", { name: "Previous step" }).click();
  await shows(5, "the button for the previous step");
  for (const [go, step] of [
    ["goBack", 6],
    ["goBack", 5],
    ["goBack", 4],
    ["goForward", 5],
    ["goBack", 4],
    ["goBack", 3],
    ["goForward", 4],
    ["goForward", 5],
  ] as const) {
    await page[go]();
    await shows(step, `${go} to step ${step}`);
  }
}
async function load(page: Page) {
  const open = new Map<object, string>(),
    from = Date.now();
  page.on("request", (r) => open.set(r, `${r.url().slice(BASE.length)} (asked after ${Date.now() - from} ms)`));
  page.on("requestfinished", (r) => open.delete(r));
  page.on("requestfailed", (r) => open.delete(r));
  try {
    await page.goto(`${BASE}#/${["pools", "ai", "buyer", "", "map"][visits % 5]}`, { timeout: 12_000 });
  } catch (e) {
    faults++;
    const state = await Promise.race([
      page
        .evaluate(
          () => `${document.readyState}, ${performance.getEntriesByType("resource").length} files, ${document.title}`,
        )
        .catch(String),
      new Promise<string>((r) => setTimeout(r, 3000, "the page does not answer")),
    ]);
    reports.push(
      `${String(e).split("\n")[0]}\n  still open: ${[...open.values()].join(", ") || "nothing"}\n  ${state}`,
    );
  }
}

await Promise.all(
  Array.from({ length: Number(tabs) }, async () => {
    while (Date.now() < until) {
      const context = await visitor();
      try {
        await (what === "load" ? load : demo)(await context.newPage());
      } catch (e) {
        faults++;
        reports.push(String(e).slice(0, 400));
      }
      visits++;
      await context.close();
    }
  }),
);
await browser.close();
server.kill();
console.log(`${name}, ${what}: ${visits} visits, ${faults} faults\n\n${reports.slice(0, 12).join("\n\n")}`);
process.exitCode = faults ? 1 : 0;
process.exitCode = faults ? 1 : 0;
