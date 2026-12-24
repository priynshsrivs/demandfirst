import { expect, test } from "./app";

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
  "/join",
];

for (const path of PAGES) {
  test(`every button on ${path} does something`, async ({ app, page, problems }) => {
    test.setTimeout(100_000);
    // Any change to the page counts as an answer. With movement on, the page changes by itself, and a dead button would pass.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/rest/v1/**", (r) =>
      r.fulfill({ status: 503, json: { code: "x", message: "closed for this test" } }),
    ); // no real sessions from here
    await app.open(path);
    const buttons = page.locator("button:visible:enabled"),
      dead: string[] = [];
    const total = await buttons.count();
    expect(total).toBeGreaterThan(1);
    for (let i = 0; i < total; i++) {
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await page.goto("about:blank");
      problems.length = 0; // some browsers complain about files that were still loading when we left
      await app.open(path);
      const b = buttons.nth(i),
        name = await b.evaluate((e) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim());
      expect(name, `button ${i + 1} on ${path} has no name`).not.toBe("");
      await b.scrollIntoViewIfNeeded();
      await page.evaluate(() => {
        const w = window as unknown as { seen: number };
        w.seen = 0;
        new MutationObserver((m) => {
          w.seen += m.length;
        }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      });
      const url = page.url();
      await b.click();
      const moved = await expect
        .poll(
          async () =>
            page.url() !== url ||
            (await page.evaluate(
              () => (window as unknown as { seen: number }).seen > 0 || document.activeElement?.tagName === "INPUT",
            )),
          { timeout: 2500 },
        )
        .toBe(true)
        .then(
          () => true,
          () => false,
        );
      if (!moved) dead.push(name);
      await expect(page.getByRole("heading", { level: 1 }).first(), `after "${name}"`).toBeAttached();
      expect(
        problems.filter((p) => !/\b503\b/.test(p)),
        `after "${name}"`,
      ).toEqual([]);
    }
    expect(dead, "buttons that did nothing").toEqual([]);
    problems.length = 0;
  });
}
