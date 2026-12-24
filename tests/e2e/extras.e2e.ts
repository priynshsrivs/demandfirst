import type { Locator, Page } from "@playwright/test";
import { type App, audit, expect, settled, sideways, test } from "./app";

/** The part that listens is fetched last. It says hello in the console, and the footer button appears with the first find. */
async function listening(page: Page, open: () => Promise<unknown>) {
  const hello = page.waitForEvent("console", { predicate: (m) => m.text().includes("DemandFirst"), timeout: 25_000 });
  await open();
  await hello;
}
/** The line itself, and that it counts. */
const says = async (app: App, line: string) => {
  await expect(app.toast(line)).toBeVisible({ timeout: 25_000 });
  await expect(app.toast(line)).toContainText("Secret 1 of 6.");
};
const found = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("df-secrets") ?? "[]") as string[]);
const often = async (target: Locator, times: number) => {
  for (let i = 0; i < times; i++) await target.click();
};
const CHEAT = "ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a".split(" ");

const SECRETS: Record<string, (app: App, page: Page) => Promise<void>> = {
  async hoodie(app, page) {
    await listening(page, () => app.open("/"));
    await settled(page);
    const crowd = page.locator(".crowd");
    await crowd.scrollIntoViewIfNeeded();
    await often(crowd, 3);
    await expect(crowd).toContainText("Hey. I am one of 500.");
    await often(crowd, 4);
    await says(app, "Maroon? Find 399 others first.");
    await expect(crowd.locator(".made")).toHaveAttribute("data-dye", "maroon");
    // and back, without a pointer
    await page.keyboard.type("navy");
    await expect(crowd.locator(".made")).toHaveAttribute("data-dye", "navy");
  },
  async belt(app, page) {
    await listening(page, () => app.open("/"));
    const logo = page.getByRole("banner").getByRole("link", { name: "DemandFirst, home" }),
      belt = app.section("Make first, hope later");
    if (app.narrow) await often(logo, 5);
    else for (const key of CHEAT) await page.keyboard.press(key);
    await expect(belt).toBeVisible();
    await says(app, "Nobody asked for any of this.");
    await expect(belt.getByRole("button", { name: "Stop the factory" })).toBeFocused();
    await expect(belt).toContainText("Made 36, ordered 0", { timeout: 15_000 });
    expect(await sideways(page)).toBe(0);
    expect(await audit(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(belt).toHaveCount(0);
  },
  async wish(app, page) {
    await listening(page, () => app.open("/ai"));
    await page.getByLabel("Type any demand").fill("more sleep please");
    await page.getByRole("button", { name: "See where it goes" }).click();
    await says(app, "Sleep is out of stock until the hackathon ends.");
    await expect(page.getByText("Goes nowhere yet.")).toBeVisible(); // the honest answer is still there
  },
  async lost(app, page) {
    await listening(page, () => app.open("/nowhere"));
    await page.getByRole("button", { name: "I want this page" }).click();
    await says(app, "Counted. Tell 399 friends.");
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "1 of 400 people");
    expect(await audit(page)).toEqual([]);
  },
  async lamp(app, page) {
    await listening(page, () => app.open("/pools"));
    if (app.narrow) await page.getByRole("button", { name: "Open menu" }).click();
    await settled(page);
    const at = (await page.getByRole("button", { name: /^Switch to (light|dark) mode$/ }).boundingBox())!;
    for (let i = 0; i < 6; i++) await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await says(app, "Easy. The night shift thinks it is morning.");
    await expect(app.dialog("Menu")).toHaveCount(0); // it would cover the line
  },
  async hope(app, page) {
    await listening(page, () => app.open("/pitch"));
    const word = page.getByRole("contentinfo").getByText("hope", { exact: true });
    if (app.narrow) await word.click();
    else await page.keyboard.type("hope");
    await says(app, "Hope is not a production plan.");
    await expect(word).toHaveAttribute("data-struck", "");
  },
};

for (const reducedMotion of ["no-preference", "reduce"] as const)
  for (const [name, find] of Object.entries(SECRETS))
    test(`the secret "${name}" can be found${reducedMotion === "reduce" ? " with less movement" : ""}`, async ({
      app,
      page,
    }) => {
      test.setTimeout(60_000);
      await page.emulateMedia({ reducedMotion });
      await find(app, page);
      expect(await found(page)).toEqual([name]);
    });

test("the footer keeps count, gives hints, and remembers", async ({ app, page }) => {
  await listening(page, () => app.open("/nowhere"));
  const count = page.getByRole("contentinfo").getByRole("button", { name: /secrets found$/ });
  await expect(count).toHaveCount(0); // nothing gives them away
  await page.getByRole("button", { name: "I want this page" }).click();
  await expect(count).toHaveText("1 of 6 secrets found");
  await page.reload();
  await count.click();
  const list = app.dialog("Hidden on this site");
  await expect(list.getByRole("listitem")).toHaveCount(6);
  await expect(list.getByText("Found.")).toHaveCount(1);
  await expect(list.getByText("Hint.")).toHaveCount(5);
  expect(await audit(page)).toEqual([]);
  // the last one
  await page.evaluate(() =>
    localStorage.setItem("df-secrets", JSON.stringify(["hoodie", "belt", "wish", "lost", "lamp", "<b>", 7])),
  );
  await page.reload();
  await expect(count).toHaveText("5 of 6 secrets found");
  await page.getByRole("contentinfo").getByText("hope", { exact: true }).click();
  await expect(app.toast("That was the last of 6 secrets.")).toBeVisible();
  await expect(count).toHaveText("6 of 6 secrets found");
  // the next visitor at this screen starts from nothing
  await page.getByRole("button", { name: "Reset the demo" }).click();
  await expect(app.toast("Demo reset")).toBeVisible();
  await expect(count).toHaveCount(0);
  expect(await found(page)).toEqual([]);
});

test("nobody jokes while the idea is being presented", async ({ app, page }) => {
  await listening(page, () => app.open("/"));
  await settled(page);
  await page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }).click();
  await expect(page.locator(".tour")).toBeVisible();
  await page.keyboard.type("hopemaroon");
  const crowd = page.locator(".crowd");
  if (await crowd.isVisible()) await often(crowd, 7);
  await page.waitForTimeout(600);
  await expect(page.locator(".tickled")).toHaveCount(0);
  await expect(page.locator(".toast")).toHaveCount(0);
  expect(await found(page)).toEqual([]);
});
