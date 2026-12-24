import type { Page } from "@playwright/test";
import { expect, readThrough, settled, takenOver, test } from "./app";

const PAGES = [
  "/",
  "/pools",
  "/pools/vit-hoodie",
  "/buyer",
  "/maker",
  "/admin",
  "/map",
  "/ai",
  "/pitch",
  "/live",
  "/not-a-page",
];
const waiting = (page: Page) =>
  page.locator('[data-in="wait"]').evaluateAll((all) => all.map((e) => e.textContent!.slice(0, 40)));

/** Remembers which properties were ever animated, and what was moved from code. */
const record = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { moved: Set<string>; pushed: string[] },
      about = ["offset", "computedOffset", "easing", "composite"];
    w.moved = new Set();
    w.pushed = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      w.pushed.push(this.getAttribute("class") ?? this.tagName);
      return animate.apply(this, a);
    };
    const look = () => {
      for (const { effect } of document.getAnimations())
        for (const frame of (effect as KeyframeEffect).getKeyframes())
          for (const property of Object.keys(frame))
            // a button or a tab may fade from one colour to another
            if (!about.includes(property) && !/color$/i.test(property)) w.moved.add(property);
      requestAnimationFrame(look);
    };
    look();
  });

test("only cheap things move, every part of every page comes in, and then all is still", async ({ app, page }) => {
  test.setTimeout(90_000);
  await record(page);
  for (const path of PAGES) {
    await app.open(path);
    await readThrough(page);
    expect(await waiting(page), path).toEqual([]);
    await settled(page);
    const moved = await page.evaluate(() => [...(window as unknown as { moved: Set<string> }).moved]);
    expect(
      moved.filter((p) => !["transform", "translate", "rotate", "scale", "opacity", "clipPath"].includes(p)),
      `${path} animates something a phone cannot keep up with`,
    ).toEqual([]);
    if (path === "/") expect(moved).toEqual(expect.arrayContaining(["transform", "opacity", "clipPath"]));
    const endless = () =>
      page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).length);
    await expect.poll(endless, { message: `${path} never comes to rest`, timeout: 25_000 }).toBe(0);
  }
});

test("with less movement wanted, every page is simply finished", async ({ app, page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of PAGES) {
    await app.open(path);
    await page.waitForTimeout(150);
    await expect(page.locator("[data-in]"), path).toHaveCount(0);
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running" && Number(a.effect?.getComputedTiming().duration) > 50)
        .map((a) => (a as CSSAnimation).animationName),
    );
    expect(moving, path).toEqual([]);
  }
});

test("on paper nothing is missing", async ({ app, page }) => {
  await app.open("/");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect((await waiting(page)).length).toBeGreaterThan(3);
  await page.emulateMedia({ media: "print" });
  const hidden = await page
    .locator('[data-in="wait"]')
    .evaluateAll((all) => all.filter((e) => getComputedStyle(e).opacity !== "1").length);
  expect(hidden).toBe(0);
});

test("what somebody is reading stays put when the app takes over", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/assets\/[^/]+\.js$/, async (r) => {
    await held;
    await r.continue();
  });
  // Scrolled down on a slow connection, or reloaded halfway: the page is there, the script is not.
  await page.goto("", { waitUntil: "commit" });
  await page.getByRole("heading", { name: "We tested it against plain keyword search." }).scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const w = window as unknown as { touched: string[] };
    w.touched = [];
    new MutationObserver((all) => {
      for (const { target } of all) {
        const { top, bottom } = (target as Element).getBoundingClientRect();
        if (top < innerHeight && bottom > 0) w.touched.push(target.textContent!.slice(0, 40));
      }
    }).observe(document, { subtree: true, attributeFilter: ["data-in"] });
  });
  release();
  await takenOver(page);
  expect(await page.evaluate(() => (window as unknown as { touched: string[] }).touched)).toEqual([]);
});

test("Back shows a page the way it was left, without playing it again", async ({ app, page }) => {
  await app.open("/pitch");
  await readThrough(page);
  await app.nav("Buyer");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you want made?");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/We earn 5%/);
  await expect(page.locator("main [data-in]")).toHaveCount(0);
});

test("a click is not lost while the new light spreads", async ({ app, page }) => {
  await app.open("/pools");
  if (app.narrow) await page.getByRole("button", { name: "Open menu" }).click();
  await settled(page);
  const middle = async (name: string | RegExp, role: "button" | "link") => {
    const b = (await (app.narrow ? app.dialog("Menu") : page.getByRole("banner"))
      .getByRole(role, { name })
      .boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  const lamp = await middle(/^Switch to (light|dark) mode$/, "button"),
    link = await middle("Business", "link"),
    dark = () => page.evaluate(() => document.documentElement.classList.contains("dark")),
    was = await dark();
  await page.mouse.click(...lamp);
  await page.waitForTimeout(120);
  await page.mouse.click(...link);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/We earn 5%/);
  await expect.poll(dark).toBe(!was);
  await expect(page.locator("html")).not.toHaveClass(/lamp/);
});

test("a product keeps its picture on the way from the list to its page", async ({ app, page }) => {
  await record(page);
  await app.open("/pools");
  await settled(page);
  const pushed = () => page.evaluate(() => (window as unknown as { pushed: string[] }).pushed);
  expect((await pushed()).filter((c) => /\btile\b/.test(c))).toEqual([]);
  await page.getByRole("link", { name: "VIT custom batch hoodie" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("VIT custom batch hoodie");
  await expect.poll(async () => (await pushed()).filter((c) => /\btile\b/.test(c)).length).toBe(1);
});

test("an accepted bid is celebrated for a moment, and not at all with less movement", async ({ app, page }) => {
  const threads = page.locator(".threads");
  await app.award();
  await expect(app.toast("Accepted at ₹610")).toBeVisible();
  await expect(threads).toHaveCount(1);
  await expect(threads).toHaveCount(0);

  await page.evaluate(() => localStorage.clear());
  await page.goto("about:blank");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector(".threads")) console.error("something was thrown about");
    }).observe(document, { subtree: true, childList: true });
  });
  await app.award();
  await expect(app.toast("Accepted at ₹610")).toBeVisible();
});
