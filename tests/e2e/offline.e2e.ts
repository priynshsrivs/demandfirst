import { stepsFor } from "../../src/demo/steps.ts";
import { expect, test } from "./app";

// Only Chromium lets a test cut a page and its service worker off from the network.
test.skip(({ browserName }) => browserName !== "chromium");
test.use({ serviceWorkers: "allow" });

test("the Wi-Fi drops in the middle of the demo", async ({ app, page, context, problems }) => {
  test.setTimeout(90_000);
  await app.open("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const k = (await caches.keys()).find((x) => x.startsWith("df-app-"));
        return k ? (await (await caches.open(k)).keys()).length : 0;
      }),
    )
    .toBeGreaterThan(30);
  await page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }).click();
  const bar = page.getByRole("region", { name: "Guided demo" }),
    steps = stepsFor("full");
  const next = () => bar.getByRole("button", { name: "Next" }).click();
  await next();
  await next();
  await expect(page.getByText("Language model ready.").first()).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => page.evaluate(async () => (await (await caches.open("df-model-1")).keys()).length))
    .toBeGreaterThan(2);

  await context.setOffline(true);
  await page.reload();
  for (let i = 2; i < steps.length; i++) {
    await expect(bar).toContainText(steps[i].title);
    if (steps[i].id === "match") {
      await expect(page.locator('[data-tour="match"]')).toContainText("499 people want this too.", { timeout: 25_000 });
      await expect(page.locator('[data-tour="match"]').getByRole("row", { name: /^Score/ })).toContainText(
        "needs 0.36",
      ); // the real model, not the fallback
    }
    if (i < steps.length - 1) await next();
  }
  await bar.getByRole("button", { name: "Explore it yourself" }).click();
  // and the app itself goes on working
  await app.open("/buyer");
  await app.demand("bottle that keeps chai hot till evening", 700);
  await expect(page.locator('[data-tour="match"]')).toContainText(/412 people want this too/);
  expect(problems).toEqual([]);
  await app.open("/live");
  await page.getByRole("button", { name: "Start a shared session" }).click();
  await expect(page.getByText("The demo server did not answer. Check the connection and try again.")).toBeVisible({
    timeout: 15_000,
  });
  expect(problems.splice(0).filter((x) => !x.includes("ERR_INTERNET_DISCONNECTED"))).toEqual([]); // that request had to fail
  await context.setOffline(false);
});
