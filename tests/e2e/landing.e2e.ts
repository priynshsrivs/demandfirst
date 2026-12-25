import { expect, fits, settled, test } from "./app";

test("the first box takes your words to the buyer page", async ({ app, page }) => {
  await app.open("/");
  await page.getByLabel("What do you want made?").fill("navy hoodie with our batch year, L");
  await page.getByRole("button", { name: "Ask for it" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you want made?");
  await expect(page.getByLabel("Your demand")).toHaveValue("navy hoodie with our batch year, L");
});

test("words typed before the script has arrived are kept", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/assets\/[^/]+\.js$/, async (r) => {
    await held;
    await r.continue();
  });
  await page.goto("", { waitUntil: "commit" });
  const box = page.getByLabel("What do you want made?");
  await box.fill("warm hoodie for early labs, size M");
  release();
  // React marks the elements it has taken over
  await expect
    .poll(() => box.evaluate((e) => Object.keys(e).some((k) => k.startsWith("__react"))), { timeout: 15_000 })
    .toBe(true);
  await expect(box).toHaveValue("warm hoodie for early labs, size M");
  await page.getByRole("button", { name: "Ask for it" }).click();
  await expect(page.getByLabel("Your demand")).toHaveValue("warm hoodie for early labs, size M");
});

test("the hoodie loads, with five whole messages around it that never cover each other", async ({ app, page }) => {
  await app.open("/");
  await settled(page);
  const hero = page.locator('[data-tour="hero"]'),
    picture = hero.getByRole("img"); // its outline, which waits underneath until the hoodie is made, has no name
  await expect(picture).toHaveCount(1);
  expect(await picture.evaluate(async (i: HTMLImageElement) => (await i.decode(), i.naturalWidth))).toBeGreaterThan(
    200,
  );
  await expect(hero.getByRole("listitem")).toHaveCount(5);
  await picture.scrollIntoViewIfNeeded();
  const boxes = await hero.locator(".say, .say-sum").evaluateAll((all) =>
    all.map((e) => {
      const r = e.getBoundingClientRect();
      return { what: e.textContent!, x: r.x, y: r.y, r: r.right, b: r.bottom };
    }),
  );
  const width = page.viewportSize()!.width;
  for (const [i, a] of boxes.entries()) {
    expect(a.x, a.what).toBeGreaterThanOrEqual(0);
    expect(a.r, a.what).toBeLessThanOrEqual(width);
    for (const b of boxes.slice(i + 1))
      expect(a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y, `"${a.what}" and "${b.what}" overlap`).toBe(true);
  }
});

test("the scroll story runs forward and back without taking over scrolling", async ({ app, page }) => {
  await app.open("/");
  const scenes = page.locator(".story-scene");
  await expect(scenes).toHaveCount(6);
  await scenes.first().scrollIntoViewIfNeeded();
  await page.locator(".story-stage canvas").waitFor();
  const to = (t: number) =>
    page.evaluate((t) => {
      const ol = document.querySelector(".story-scenes")!,
        li = ol.firstElementChild as HTMLElement,
        pin = parseFloat(getComputedStyle(li.firstElementChild!).top) || 0;
      window.scrollTo(0, scrollY + ol.getBoundingClientRect().top - pin + t * li.offsetHeight);
    }, t);
  const picture = () =>
    page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>(".story-stage canvas")!;
      let h = 0;
      const o = Object.assign(document.createElement("canvas"), { width: c.width, height: c.height }).getContext("2d", {
        willReadFrequently: true,
      })!;
      o.drawImage(c, 0, 0);
      const d = o.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 97) h = (h * 31 + d[i]) | 0;
      return h;
    });
  const stage = page.locator(".story-stage"),
    seen = new Set<number>();
  for (const [t, words] of [
    [0.2, null],
    [1.7, null],
    [2.9, "500"],
    [4.9, "₹610"],
    [5.9, "₹640.50"],
  ] as const) {
    await to(t);
    // The picture follows the scroll position frame by frame, so a slow machine needs more time but not more frames.
    await page.evaluate(async () => {
      for (let i = 0; i < 45; i++) await new Promise((r) => requestAnimationFrame(r));
    });
    if (t < 4) seen.add(await picture());
    if (words) await expect(stage).toContainText(words);
  }
  expect(seen.size, "the picture changes from scene to scene").toBe(3);
  await expect(stage.locator(".price-tag")).toHaveAttribute("data-on", "true");
  await to(0.2);
  await expect(stage.locator(".price-tag")).toHaveAttribute("data-on", "false");
  // an ordinary wheel turn moves the page by an ordinary amount
  const y = await page.evaluate(() => scrollY);
  await page.evaluate(() => window.scrollBy(0, 300));
  expect(Math.abs((await page.evaluate(() => scrollY)) - y - 300)).toBeLessThan(3);
});

test("with reduced motion, every scene has a still picture instead", async ({ app, page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await app.open("/");
  await expect(page.locator(".story-stage canvas")).toHaveCount(0);
  for (const s of await page.locator(".story-scene").all()) {
    await s.scrollIntoViewIfNeeded();
    const still = s.locator(".story-still > *").first();
    await expect(still).toBeVisible();
    await expect.poll(async () => (await still.boundingBox())?.height ?? 0).toBeGreaterThan(80);
    // Beside the words when there is room, below them when there is not. Asked again
    // until it holds: a placeholder gives way to the picture while we look.
    const wide = page.viewportSize()!.width >= 1024;
    await expect
      .poll(async () => {
        const [words, picture] = [await s.locator(".story-copy").boundingBox(), await still.boundingBox()];
        if (!words || !picture) return "not there yet";
        if (picture.x >= words.x + words.width) return "beside";
        return picture.y >= words.y + words.height ? "below" : "overlapping";
      })
      .toBe(wide ? "beside" : "below");
  }
  await fits(page);
});

test("the whole landing page reads without JavaScript", async ({ browser, baseURL, colorScheme, viewport }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL, colorScheme, viewport });
  const page = await context.newPage();
  await page.goto("");
  for (const h of [
    "Find buyers, then manufacture.",
    "500 students want one hoodie",
    "₹640.50, with nothing hidden in it.",
    "We tested it against plain keyword search.",
    "Reverse commerce is not new.",
  ])
    await expect(page.getByRole("heading", { name: h })).toBeVisible();
  await expect(page.getByText("₹640.50", { exact: true }).first()).toBeVisible();
  await context.close();
});

test("Back returns to the place you left", async ({ app, page }) => {
  await app.open("/");
  const link = page.getByRole("link", { name: "See every result, and the mistakes" });
  // Noted at the click itself: in a busy browser the test may scroll a little more before it clicks.
  await page.evaluate(() =>
    addEventListener("click", () => (document.documentElement.dataset.left = String(scrollY)), { capture: true }),
  );
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Is the AI really needed/);
  const y = Number(await page.evaluate(() => document.documentElement.dataset.left));
  expect(y).toBeGreaterThan(1500);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.evaluate(() => scrollTo(0, 700));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(700);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y - 30);
  await expect(link).toBeInViewport();
  await page.goForward();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(700);
});

test("each call to action goes where it says", async ({ app, page }) => {
  await app.open("/");
  await page.getByRole("link", { name: "See every result, and the mistakes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Is the AI really needed/);
  await page.goBack();
  await page.getByLabel("Type any message").fill("sardi ke liye hooded sweatshirt");
  await page.getByRole("button", { name: "See where it goes" }).click();
  await expect(page.getByText("Goes to the VIT custom batch hoodie pool.")).toBeVisible({ timeout: 25_000 });
  await page.goBack();
  await page.getByRole("link", { name: "Share one order with every phone in the room" }).click();
  await expect(page.getByRole("button", { name: "Start a shared session" })).toBeVisible();
});

test("the opening screen shows the headline, the box to type in and the demo button", async ({ app, page }) => {
  await app.open("/");
  await settled(page);
  const height = page.viewportSize()!.height;
  for (const el of [
    page.locator("#hero-h"),
    page.getByLabel("What do you want made?"),
    page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }),
  ])
    expect((await el.boundingBox())!.y).toBeLessThan(height);
  expect((await page.locator('[data-tour="hero"] img').first().boundingBox())!.y).toBeLessThan(height);
});
