import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Locator, type Page } from "@playwright/test";

/** Collects everything a visitor's console would show, and fails the test if there is anything. */
export function watch(page: Page, into: string[], name = "") {
  const own = /^Service Worker registration blocked by Playwright$|\{file: "debugger eval code/; // the test runner's own script, not the site's
  page.on("console", (m) => {
    if ((m.type() === "error" || m.type() === "warning") && !own.test(m.text()))
      into.push(`${name}${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => into.push(`${name}crash: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 400) into.push(`${name}${r.status()} ${r.url()}`);
  });
}

export const test = base.extend<{ problems: string[]; app: App }>({
  problems: [
    async ({ page }, use) => {
      const found: string[] = [];
      watch(page, found);
      await use(found);
      expect(found, "messages in the browser console").toEqual([]);
    },
    { auto: true },
  ],
  app: async ({ page }, use) => {
    await use(new App(page));
  },
});
export { expect };

/** The start page is finished HTML, there to read before the app has taken it over. Once it has, parts further down wait to be seen, unless less movement is wanted. */
export const takenOver = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(
          () => !!document.querySelector('[data-in="wait"]') || matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
      { message: "the app has taken over the start page", timeout: 20_000 },
    )
    .toBe(true);

export class App {
  constructor(readonly page: Page) {}
  /** Open a screen by its address, as a visitor with no saved state unless told otherwise. */
  async open(path: string) {
    const loaded = await this.page.goto(`#${path}`); // nothing is loaded when the app is open already
    await this.page.getByRole("heading", { level: 1 }).first().waitFor();
    if (loaded && path === "/") await takenOver(this.page);
  }
  get narrow() {
    return this.page.viewportSize()!.width < 1024;
  }
  /** Use the menu a person would use at this screen size. */
  async nav(name: "Pools" | "Buyer" | "Manufacturer" | "Admin") {
    const bar = this.narrow
      ? this.page.getByRole("navigation", { name: "Roles, quick switch" })
      : this.page.getByRole("banner");
    await bar.getByRole("link", { name, exact: true }).click();
  }
  dialog(name: string | RegExp) {
    return this.page.getByRole("dialog", { name });
  }
  toast(text: string | RegExp) {
    return this.page.locator(".toast", { hasText: text });
  }
  section(name: string) {
    return this.page.getByRole("region", { name, exact: true });
  }

  /** Write a demand and wait for the answer. */
  async demand(text: string, limit: number | string) {
    const p = this.page;
    await p.getByRole("textbox", { name: "Your demand" }).fill(text);
    await p.getByLabel("Most you would pay, each").fill(String(limit));
    await p.getByRole("button", { name: "Find who else wants it" }).click();
    await expect(p.locator('[data-tour="match"]')).toBeVisible({ timeout: 25_000 });
  }
  /** Type the code from the simulated text message. */
  async confirmPhone() {
    const d = this.dialog("Confirm it is really you");
    await d.getByRole("button", { name: "Use a demo number" }).click();
    await d.getByRole("button", { name: "Send code" }).click();
    await d.getByLabel("6-digit code").fill(await this.code(d));
    await d.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(d).toBeHidden();
  }
  async code(d: Locator) {
    return (await d.getByRole("status").innerText()).match(/\b\d{6}\b/)![0];
  }
  /** Join the hoodie pool from its own page as a confirmed buyer. */
  async joinHoodie(limit = 800, qty = "1") {
    await this.open("/pools/vit-hoodie");
    await this.page.getByRole("button", { name: "Join this pool" }).click();
    const d = this.dialog(/^Join: /);
    await d.getByLabel(/Most you would pay/).fill(String(limit));
    await d.getByLabel("Size").selectOption("L");
    await d.getByLabel("Quantity").selectOption(qty);
    await d.getByRole("button", { name: "Continue" }).click();
    await this.confirmPhone();
  }
  async award() {
    await this.open("/admin");
    await this.page.getByRole("button", { name: /^Accept ₹\d+ for VIT custom batch hoodie/ }).click();
    await this.dialog(/^Accept ₹/)
      .getByRole("button", { name: /^Accept ₹/ })
      .click();
  }
  bids(pool = "VIT custom batch hoodie") {
    return this.page.getByRole("table", { name: `Bids for ${pool}, best ranked first` }).locator("tbody tr");
  }
}
/** The place where the page itself scrolls, never sideways. */
export const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** What is too wide: a page or dialog that scrolls sideways, a table that runs past its sheet, a label that is cut off. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const found = new Set<string>(),
      root = document.documentElement,
      box = (e: Element) => e.getBoundingClientRect(),
      seen = (e: Element | null) => !e || box(e).height > 2, // a heading row only for screen readers is one pixel high
      name = (e: Element | null) => e?.textContent?.trim().slice(0, 40);
    for (const e of [root, ...document.querySelectorAll("dialog[open]")])
      if (e.scrollWidth > e.clientWidth)
        found.add(`the ${e === root ? "page" : "dialog"} scrolls sideways by ${e.scrollWidth - e.clientWidth} px`);
    for (const cell of document.querySelectorAll("th, td")) {
      const table = cell.closest("table")!,
        sheet = table.parentElement!,
        end = box(sheet).right - parseFloat(getComputedStyle(sheet).paddingRight);
      if (seen(cell) && seen(cell.closest("thead")) && box(cell).right > end + 1)
        found.add(`the table "${name(table.caption)}" runs past its sheet`);
    }
    for (const label of document.querySelectorAll("[data-pin] > :last-child, .panel .chip")) {
      const { left, right } = box(label),
        sheet = label.closest(".panel"),
        [from, to] = sheet ? [box(sheet).left, box(sheet).right] : [0, root.clientWidth];
      if (left < from || right > to) found.add(`the label "${name(label)}" is cut off`);
    }
    return [...found];
  });
/** Everything fits, in this window and in the narrowest of its kind: phone, tablet, laptop. A laptop at 400% zoom is 320 pixels wide too. */
export async function fits(page: Page) {
  const size = page.viewportSize()!;
  for (const width of [size.width, size.width < 640 ? 320 : size.width < 1024 ? 640 : 1024]) {
    await page.setViewportSize({ ...size, width });
    await expect.poll(() => tooWide(page), { message: `${width} pixels wide`, timeout: 4_000 }).toEqual([]);
  }
  await page.setViewportSize(size);
}
/** Scroll down the way a reader does, until every part of the page that waits to be seen has come in. Then back to the top. */
export const readThrough = (page: Page) =>
  page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r)),
      waiting = () =>
        [...document.querySelectorAll<HTMLElement>('[data-in="wait"]')].find((e) => e.getClientRects().length);
    await frame();
    await frame();
    for (let part = waiting(); part; part = waiting()) {
      part.scrollIntoView({ block: "center" });
      for (let i = 0; part.dataset.in === "wait"; i++) {
        if (i > 120) throw new Error(`never came in: ${part.textContent!.slice(0, 60)}`);
        await frame();
      }
    }
    scrollTo(0, 0);
  });
/** Wait until nothing is moving, so contrast and position are the final ones. What moves with the scroll position is at rest when the page is. */
export const settled = async (page: Page) => {
  await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r)),
      moving = () =>
        document
          .getAnimations()
          .filter(
            (a) =>
              a.playState === "running" &&
              a.timeline === document.timeline &&
              a.effect?.getComputedTiming().iterations !== Infinity,
          );
    await document.fonts.ready;
    for (let i = 0; i < 40; i++) {
      const busy = moving();
      if (busy.length) {
        await Promise.race([Promise.allSettled(busy.map((a) => a.finished)), new Promise((r) => setTimeout(r, 250))]);
        continue;
      }
      // WebKit reports the opacity of the last frame it drew, so the end of a fade has to be drawn before it is measured.
      await frame();
      await frame();
      if (!moving().length) return;
    }
  });
};
/** What the automatic accessibility check has to say about the page as it is now. */
export async function audit(page: Page) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return violations.map(
    (v) =>
      `${v.id}: ${v.nodes
        .slice(0, 3)
        .map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`)
        .join(" | ")}`,
  );
}
