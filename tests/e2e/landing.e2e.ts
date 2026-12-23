import { expect, settled, sideways, test } from "./app";

const lensAt = `getComputedStyle(document.querySelector(".lens")).transform`;

test("the X-ray lens moves by pointer, keyboard and from the cost list", async ({ app, page, hasTouch }) => {
  await app.open("/");
  const lens = page.getByRole("button", { name: /^X-ray lens/ }),
    costs = page.getByRole("button", { pressed: true });
  await page.waitForTimeout(2300); // the opening pass
  const start = await page.evaluate(lensAt);
  if (!hasTouch) {
    const box = (await page.locator(".lens").locator("..").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2, { steps: 6 });
    await expect.poll(() => page.evaluate(lensAt)).not.toBe(start);
  }
  await page.getByRole("button", { name: /^Embroidered lettering/ }).click();
  await expect(costs).toHaveText(/^Embroidered lettering/);
  await lens.focus();
  const before = await page.evaluate(lensAt);
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  await expect.poll(() => page.evaluate(lensAt)).not.toBe(before);
  await expect(page.locator(".lens ~ [role=status]")).toHaveText(/₹\d+ of ₹610/);
  await page.getByText("Read the X-ray as text").click();
  await expect(page.getByText(/A front view of a pullover hoodie/)).toBeVisible();
});

test("both hoodie pictures load and share one shape", async ({ app, page }) => {
  await app.open("/");
  const sizes = await page.locator('[data-tour="hero"] img').evaluateAll(async (all) =>
    Promise.all(
      (all as HTMLImageElement[]).map(async (i) => {
        await i.decode();
        return (i.naturalWidth / i.naturalHeight).toFixed(2);
      }),
    ),
  );
  expect(sizes).toEqual(["0.80", "0.80"]);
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
    await page.waitForTimeout(450);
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
  expect(await sideways(page)).toBe(0);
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
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(1500);
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Is the AI really needed/);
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
  await page.getByRole("link", { name: "Write a demand" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you want made?");
  await page.goBack();
  await page.getByRole("link", { name: "See every result, and the mistakes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Is the AI really needed/);
  await page.goBack();
  await page.getByLabel("What do you want made?").fill("sardi ke liye hooded sweatshirt");
  await page.getByRole("button", { name: "See where it goes" }).click();
  await expect(page.getByText("Goes to the VIT custom batch hoodie pool.")).toBeVisible({ timeout: 25_000 });
  await page.goBack();
  await page.getByRole("link", { name: "Share one order with every phone in the room" }).click();
  await expect(page.getByRole("button", { name: "Start a shared session" })).toBeVisible();
});

test("the opening screen shows the headline, the hoodie and both buttons", async ({ app, page }) => {
  await app.open("/");
  await settled(page);
  const height = page.viewportSize()!.height;
  for (const el of [
    page.locator("#hero-h"),
    page.getByRole("link", { name: "Write a demand" }),
    page.locator('[data-tour="hero"]').getByRole("button", { name: "Run the demo" }),
  ])
    expect((await el.boundingBox())!.y).toBeLessThan(height);
  expect((await page.locator('[data-tour="hero"] img').first().boundingBox())!.y).toBeLessThan(height);
});
