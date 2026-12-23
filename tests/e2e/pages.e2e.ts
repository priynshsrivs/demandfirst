import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, settled, sideways, test } from "./app";

const PAGES: [path: string, heading: RegExp][] = [
  ["/", /Find buyers, then manufacture/],
  ["/pools", /^Pools$/],
  ["/pools/vit-hoodie", /VIT custom batch hoodie/],
  ["/pools/campus-bottles", /bottle/i],
  ["/pools/lab-keyboards", /keyboard/i],
  ["/pools/fest-tees", /sample finished order/],
  ["/buyer", /What do you want made/],
  ["/maker", /Bid on orders/],
  ["/admin", /Run the platform/],
  ["/map", /placed by meaning/],
  ["/ai", /Is the AI really needed/],
  ["/pitch", /We earn 5%/],
  ["/live", /every phone in the room/],
  ["/join", /Join a session/],
  ["/pools/not-a-pool", /Pool not found/],
  ["/not-a-page", /Nothing is made here/],
];
const ROUTES = /^#\/($|pools$|pools\/[\w-]+$|buyer$|maker$|admin$|map$|ai$|pitch$|live$)/;
const SOURCES =
  /^https:\/\/(github\.com\/priynshsrivs\/demandfirst|help\.kickstarter\.com|help\.indiamart\.com|seller\.alibaba\.com|www\.sec\.gov|razorpay\.com|rbi\.org\.in|pib\.gov\.in|mapsvg\.com\/maps\/india$|creativecommons\.org\/licenses\/by\/4\.0)/;
/** What the two bundled fonts contain. Anything else would fall back to a different typeface. */
const DRAWN = /^[\x20-\x7e\n\t\u00a0§°±²·½×é–—‘’“”•…₹]*$/;

async function audit(page: Page) {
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

for (const [path, heading] of PAGES) {
  test(`${path} is accessible, fits the screen, and has no dead links`, async ({ app, page }) => {
    await app.open(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    expect(await sideways(page), "the page scrolls sideways").toBe(0);
    expect(await audit(page)).toEqual([]);

    const text = await page.locator("body").innerText();
    expect(
      [...text].filter((c) => !DRAWN.test(c)),
      "characters the fonts do not have",
    ).toEqual([]);
    expect(text).not.toMatch(/lorem ipsum|undefined|NaN|\[object/i);
    const links = await page.locator("a").evaluateAll((all) =>
      all.map((a) => ({
        to: a.getAttribute("href") ?? "",
        name: (a.getAttribute("aria-label") ?? a.textContent ?? "").trim(),
      })),
    );
    expect(links.filter((l) => !l.name || !(ROUTES.test(l.to) || SOURCES.test(l.to) || l.to === "#main"))).toEqual([]);
    for (const img of await page.locator("img").all())
      expect(await img.getAttribute("alt"), "a picture without alt text").not.toBeNull();
  });
}

test("dialogs and results are accessible too", async ({ app, page }) => {
  await app.open("/maker");
  await page.getByRole("button", { name: "Bid on VIT custom batch hoodie" }).click();
  await app.dialog("Place a bid").getByText("Show who stays at each price").click();
  expect(await audit(page)).toEqual([]);
  await app.open("/admin");
  await page.getByRole("button", { name: /^Accept ₹610/ }).click();
  expect(await audit(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await app.open("/pools/vit-hoodie");
  await page.getByRole("button", { name: "Join this pool" }).click();
  await app
    .dialog(/^Join: /)
    .getByRole("button", { name: "Continue" })
    .click();
  await expect(app.dialog(/^Join: /)).toContainText("Choose a size.");
  expect(await audit(page)).toEqual([]);
  await app
    .dialog(/^Join: /)
    .getByLabel("Size")
    .selectOption("L");
  await app
    .dialog(/^Join: /)
    .getByRole("button", { name: "Continue" })
    .click();
  await app.dialog("Confirm it is really you").getByRole("button", { name: "Use a demo number" }).click();
  await app.dialog("Confirm it is really you").getByRole("button", { name: "Send code" }).click();
  await expect(app.dialog("Confirm it is really you").getByRole("status")).toBeVisible();
  expect(await audit(page)).toEqual([]);
});

test("matching results are accessible", async ({ app, page }) => {
  await app.open("/ai");
  await page.getByRole("button", { name: "something to keep my chai hot till noon" }).click();
  await expect(page.getByText("Goes nowhere yet.")).toBeVisible({ timeout: 25_000 }); // a miss the page admits to
  await page.getByRole("button", { name: "something warm with a hood" }).click();
  await expect(page.getByText("Goes to the VIT custom batch hoodie pool.")).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText(/^If /).first()).toBeVisible();
  expect(await audit(page)).toEqual([]);
  expect(await sideways(page)).toBe(0);
});

test("a match that differs from the message is accessible, with its size question open", async ({ app, page }) => {
  await app.open("/buyer");
  await app.demand("grey hoodie", 800);
  const match = page.locator('[data-tour="match"]');
  await match.getByRole("button", { name: "Join with 1 hoodie" }).click();
  await expect(match).toContainText("Choose a size.");
  expect(await audit(page)).toEqual([]);
  expect(await sideways(page)).toBe(0);
});

test("the order page says what people asked for, and every counted buyer is in it once", async ({ app, page }) => {
  await app.open("/pools/vit-hoodie");
  const asked = app.section("What they asked for");
  for (const name of [/^Size/, /^Colour/]) {
    const cells = await asked.getByRole("table", { name }).getByRole("cell").allInnerTexts();
    expect(cells.reduce((sum, t) => sum + Number(t || 0), 0)).toBe(500);
  }
  await expect(asked).toContainText("128 named something else. This order is navy, and we say so before anyone joins.");
  // the next order is a new page: nothing open or typed is carried over
  await page.getByRole("button", { name: "Join this pool" }).click();
  await app.open("/pools/campus-bottles");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(asked).toContainText("This order is 1 litre");
});

test("the page does not move under the reader when the model becomes ready", async ({ app, page }) => {
  let go = () => {};
  const held = new Promise<void>((r) => {
    go = r;
  });
  await page.route("**/*.onnx", async (r) => {
    await held;
    await r.continue();
  });
  await app.open("/ai");
  await expect(page.getByText(/^Loading the language model/)).toBeVisible();
  const below = app.section("The result"),
    before = (await below.boundingBox())!.y;
  go();
  await expect(page.getByText(/^Language model ready/)).toBeVisible({ timeout: 25_000 });
  expect((await below.boundingBox())!.y).toBe(before);
});

test("the menu and the theme switch work, and the choice is remembered", async ({ app, page }) => {
  await app.open("/pools");
  const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  const was = await dark();
  if (app.narrow) await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: /^Switch to (light|dark) mode$/ }).click();
  expect(await dark()).toBe(!was);
  if (app.narrow) {
    await expect(app.dialog("Menu")).toBeVisible();
    expect(await audit(page)).toEqual([]);
    await app.dialog("Menu").getByRole("link", { name: "Business" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/We earn 5%/);
    await expect(app.dialog("Menu")).toHaveCount(0);
  }
  await page.reload();
  await page.getByRole("heading", { level: 1 }).waitFor();
  expect(await dark()).toBe(!was);
});

test("pool filters, including an empty one", async ({ app, page }) => {
  await app.open("/pools");
  const rows = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(rows).toHaveCount(5);
  await page.getByText("Gathering", { exact: true }).click();
  await expect(rows).toHaveCount(3);
  await page.getByText("Finished", { exact: true }).click();
  await expect(rows).toHaveText([/sample finished order/]);
  await page.getByText("Bidding", { exact: true }).click();
  await expect(rows).toHaveText([/VIT custom batch hoodie/]);
  await rows.first().getByRole("link").click();
  await expect(page.getByRole("link", { name: "All pools" })).toBeVisible();
});

test("the cost calculator follows the numbers and refuses nonsense", async ({ app, page }) => {
  await app.open("/pitch");
  const left = page.getByRole("row", { name: /Left from this order/ });
  await expect(left).toContainText("₹2,781");
  await expect(page.getByText("22 orders like this every month, or 11,000 buyers.")).toBeVisible();
  await page.getByLabel("Payment provider, %").fill("1");
  await expect(left).toContainText("₹5,984");
  await expect(page.getByText("11 orders like this every month, or 5,500 buyers.")).toBeVisible();
  await page.getByLabel("Our fee, %").fill("0");
  await expect(left).toContainText("-₹");
  await expect(page.getByText("every order loses money")).toBeVisible();
  await page.getByLabel("Our fee, %").fill("abc");
  await expect(page.getByText("0 to 30")).toBeVisible();
  await page.getByRole("button", { name: "Back to our numbers" }).click();
  await expect(left).toContainText("₹2,781");
});

test("the demand map places a new message and filters by pool", async ({ app, page }) => {
  await app.open("/map");
  await page.getByLabel("Your message").fill("warm hodie for 8 am labs");
  await page.getByRole("button", { name: "Put it on the map" }).click();
  await expect(page.getByText(/^It joins VIT custom batch hoodie, score 0\.\d\d$/)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole("img", { name: /Your demand lands among the hoodies/ })).toBeVisible();
  // it sits beside its closest messages, not in the gap between two groups of them
  const reach = () =>
    page.locator('[data-tour="map"] line').evaluateAll((all) =>
      Math.min(
        ...all.map((l) => {
          const n = (k: string) => Number(l.getAttribute(k));
          return Math.hypot(n("x1") - n("x2"), n("y1") - n("y2"));
        }),
      ),
    );
  expect(await reach()).toBeLessThan(60);
  await page.getByLabel("Your message").fill("garam pullover chahiye college ke naam ke saath, XL");
  await page.getByRole("button", { name: "Put it on the map" }).click();
  await expect(page.getByText("It joins VIT custom batch hoodie, score 0.57")).toBeVisible();
  // one line for each message in the list beside it, and no unexplained ones
  await expect(page.locator('[data-tour="map"] line')).toHaveCount(4);
  expect(await reach()).toBeLessThan(60);
  await page.getByRole("button", { name: "bean bag for the common room" }).click();
  await expect(page.getByText(/^No pool fits\. Best score/)).toBeVisible({ timeout: 25_000 });
  await page.getByLabel("Pool", { exact: true }).selectOption({ index: 1 });
  await expect(page.getByRole("table", { name: "Verified buyers by place" })).toContainText("342");
});

test("a page asked for by address opens without the landing page flashing first", async ({ page }) => {
  await page.goto("#/pools", { waitUntil: "commit" });
  await page.getByRole("heading", { level: 1, name: "Pools" }).waitFor();
  await expect(page.locator("#hero-h")).toHaveCount(0);
});

for (const host of ["one that sends security headers", "one that cannot, like GitHub Pages"]) {
  test(`the site refuses to run inside another page, on ${host}`, async ({ page, problems, baseURL }) => {
    await page.route("http://evil.localhost/", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>Win a hoodie</title><iframe src="${baseURL}" width="800" height="600"></iframe>`,
      }),
    );
    if (host.includes("cannot"))
      await page.route(baseURL!, async (r) => {
        const res = await r.fetch();
        await r.fulfill({ status: 200, contentType: "text/html", body: await res.text() });
      });
    await page.goto("http://evil.localhost/", { waitUntil: "commit" });
    if (host.includes("cannot")) {
      const frame = page.frameLocator("iframe");
      await expect(frame.locator(".framed-note")).toBeVisible();
      await expect(frame.getByRole("link", { name: "Write a demand" })).toBeHidden();
    } else
      await expect
        .poll(() => [...problems, ...page.frames().map((f) => f.url())].join("\n"))
        .toMatch(/frame-ancestors|X-Frame-Options|chrome-error:/); // the browser says it refused
    problems.length = 0;
  });
}
