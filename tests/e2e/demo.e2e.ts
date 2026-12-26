import type { Page } from "@playwright/test";
import { stepsFor } from "../../src/demo/steps.ts";
import { moves, record } from "../moves";
import { expect, sideways, test } from "./app";

/** What the audience has to see at each step, besides the caption. */
const SHOWS: Record<string, string | RegExp> = {
  start: "Find buyers, then manufacture.",
  write: "Your demand",
  match: "499 people want this too.",
  map: "Hoodies",
  count: "Counted. Waiting for a bid to be accepted.",
  book: "₹800",
  bid: "Tiruppur Knit Co.",
  award: "Accept ₹610",
  price: /Paid, simulated[\s\S]*₹640\.50/,
  proof: "0.93",
  money: "₹2,781",
};
const demo = (page: Page) => page.getByRole("region", { name: "Guided demo" });

/** This step is on, its caption is right, and the thing it talks about starts right under the header, or as high as the page allows. */
async function showing(page: Page, length: "full" | "short", index: number) {
  const steps = stepsFor(length),
    step = steps[index];
  await expect(demo(page)).toContainText(`${index + 1} of ${steps.length}`);
  await expect(demo(page)).toContainText(step.title);
  await expect(page).toHaveURL(new RegExp(`#${step.route}$`));
  const target = page.locator(`[data-tour="${step.target}"]`);
  await expect(target).toContainText(SHOWS[step.id], { timeout: 25_000 });
  await expect
    .poll(
      () =>
        page.evaluate((t) => {
          const el = document.querySelector(`[data-tour="${t}"][data-spot]`),
            bar = document.querySelector(".tour")!.getBoundingClientRect().top,
            head = document.querySelector("header")!.getBoundingClientRect().bottom;
          if (!el) return "not marked";
          const r = el.getBoundingClientRect(),
            end = scrollY + innerHeight > document.documentElement.scrollHeight - 2;
          return r.top > head - 2 && r.top < (end ? bar - 90 : head + 32) && r.bottom > head + 90
            ? "in view"
            : `from ${Math.round(r.top)} to ${Math.round(r.bottom)}, between ${Math.round(head)} and ${Math.round(bar)}`;
        }, step.target),
      { message: `step ${step.id}` },
    )
    .toBe("in view");
}
const next = (page: Page) => demo(page).getByRole("button", { name: "Next" }).click();
test.beforeEach(({ page }) => page.addInitScript(record));
test.afterEach(async ({ page }, { status, expectedStatus }) => {
  if (status !== expectedStatus) console.log(`What moved the page:\n  ${await page.evaluate(moves).catch(String)}`);
});

test("the full demo, twice in a row, leaves your own data alone", async ({ app, page }) => {
  test.setTimeout(120_000);
  await app.joinHoodie();
  await expect(page.getByText("You are in this pool.")).toBeVisible();
  await app.open("/");
  await page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }).click();
  for (let run = 0; run < 2; run++) {
    for (let i = 0; i < stepsFor("full").length; i++) {
      await showing(page, "full", i);
      expect(await sideways(page)).toBe(0);
      if (i < stepsFor("full").length - 1) await next(page);
    }
    if (run === 0) await demo(page).getByRole("button", { name: "Again" }).click();
  }
  await demo(page).getByRole("button", { name: "Explore it yourself" }).click();
  await expect(demo(page)).toHaveCount(0);
  await app.open("/pools/vit-hoodie");
  await expect(page.getByText("501", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("You are in this pool.")).toBeVisible();
});

test("the 60-second version", async ({ app, page }) => {
  await app.open("/");
  await page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }).click();
  await demo(page).getByRole("button", { name: "60-second version" }).click();
  const steps = stepsFor("short");
  expect(steps.reduce((s, x) => s + x.short!, 0)).toBeLessThanOrEqual(60);
  expect(stepsFor("full").reduce((s, x) => s + x.seconds, 0)).toBeLessThanOrEqual(180);
  for (let i = 0; i < steps.length; i++) {
    await showing(page, "short", i);
    if (i < steps.length - 1) await next(page);
  }
  await demo(page).getByRole("button", { name: "Explore it yourself" }).click();
  await expect(demo(page)).toHaveCount(0);
});

test("a refresh, going back, and the browser's own buttons", async ({ app, page }) => {
  await app.open("/pools");
  if (app.narrow && page.viewportSize()!.width < 416) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await app.dialog("Menu").getByRole("button", { name: "Run the demo" }).click();
  } else await page.getByRole("banner").getByRole("button", { name: "Run the demo" }).click();
  for (let i = 0; i < 5; i++) {
    await showing(page, "full", i);
    await next(page);
  }
  await showing(page, "full", 5);
  await page.reload();
  await showing(page, "full", 5);
  await demo(page).getByRole("button", { name: "Previous step" }).click();
  await showing(page, "full", 4);
  await page.goBack();
  await showing(page, "full", 5);
  await page.goBack();
  await showing(page, "full", 4);
  await page.goBack();
  await showing(page, "full", 3);
  await page.goForward();
  await showing(page, "full", 4);
  await page.waitForTimeout(700); // long enough for the map step's answer, which must not turn up here
  await expect(page.locator('[data-tour="match"]')).toHaveCount(0);
  await demo(page).getByRole("button", { name: "End the demo" }).click();
  await expect(demo(page)).toHaveCount(0);
  await expect(app.section("Your pools")).toContainText("You have not joined a pool yet");
});

test("a presenter's clicker and the arrow keys", async ({ app, page }) => {
  await app.open("/");
  await page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }).click();
  await showing(page, "full", 0);
  for (const [key, at] of [
    ["PageDown", 1],
    ["ArrowRight", 2],
    ["ArrowRight", 3],
    ["PageUp", 2],
    ["ArrowLeft", 1],
  ] as const) {
    await page.keyboard.press(key);
    await showing(page, "full", at);
  }
  await page.keyboard.press("Escape");
  await expect(demo(page)).toHaveCount(0);
});

test("if the model cannot load, matching goes on and says so", async ({ app, page, problems }) => {
  await page.route("**/model/**", (r) => r.abort());
  await app.open("/buyer");
  await app.demand("Navy VIT hoodie with embroidered logo, size L", 800);
  await expect(page.locator('[data-tour="match"]')).toContainText("500 people want this too.");
  await expect(page.getByText(/The model could not load .* Using keyword matching instead\./)).toBeVisible();
  await page.unroute("**/model/**");
  await page.getByRole("button", { name: "Try the model again" }).click();
  await expect(page.getByText("Language model ready.").first()).toBeVisible({ timeout: 25_000 });
  problems.length = 0; // the browser reports the request this test blocked
});
