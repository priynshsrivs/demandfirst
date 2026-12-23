import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./app";

// Safari leaves links out of the Tab order unless the visitor changes a setting, so this runs in the other two.
test.skip(({ browserName }) => browserName === "webkit");

/** Press Tab until this has focus. On the way, whatever has focus must show a ring and must not hide under a bar. A message may cover it for a few seconds. */
async function tabTo(page: Page, target: Locator, by: "Tab" | "Shift+Tab" = "Tab") {
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press(by);
    const look = () =>
      page.evaluate(() => {
        const e = document.activeElement as HTMLElement | null;
        if (!e || e === document.body || e.id === "main") return null;
        const ring = [e, e.closest("label"), e.closest(".lens")?.querySelector("button")].some((x) => {
          if (!x) return false;
          const s = getComputedStyle(x);
          return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2;
        });
        const r = e.getBoundingClientRect(),
          x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)),
          y = r.top + Math.min(r.height / 2, 24),
          hit = document.elementFromPoint(x, y);
        return {
          what: `${e.tagName} ${(e.getAttribute("aria-label") ?? e.innerText ?? "").slice(0, 40)}`,
          ring,
          seen:
            !!hit &&
            (e.contains(hit) || hit.contains(e) || !!e.closest("label")?.contains(hit) || !!hit.closest(".toast")),
        };
      });
    const at = await look();
    if (at) await expect.poll(look, { message: at.what, timeout: 1500 }).toEqual({ ...at, ring: true, seen: true });
    if (await target.evaluate((e) => e === document.activeElement)) return;
  }
  throw new Error(`Tab never reached ${target}`);
}
const type = (page: Page, text: string) => page.keyboard.type(text);

test("the whole story with nothing but a keyboard", async ({ app, page }) => {
  test.setTimeout(90_000);
  await app.open("/");
  const press = async (target: Locator, key = "Enter") => {
    await tabTo(page, target);
    await page.keyboard.press(key);
  };
  const goTo = async (role: "Buyer" | "Manufacturer" | "Admin") => {
    await app.nav(role);
    await expect(page.locator("#main")).toBeFocused();
  }; // a new page takes the focus

  // the first thing Tab offers is a way past the menu
  await press(page.getByRole("link", { name: "Skip to content" }));
  await expect(page.locator("#main")).toBeFocused();
  await tabTo(page, page.getByRole("button", { name: /^X-ray lens/ }));
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".lens ~ [role=status]")).toHaveText(/₹\d+ of ₹610/);
  await tabTo(page, page.getByRole("link", { name: "Write a demand" }), "Shift+Tab");
  await page.keyboard.press("Enter");

  // buyer: write, match, join, confirm
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you want made?");
  await tabTo(page, page.getByLabel("Your demand"));
  await type(page, "VIT hoodie size M");
  await tabTo(page, page.getByLabel("Most you would pay, each"));
  await type(page, "800");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "500 people want this too." })).toBeFocused(); // straight to the answer
  await press(page.locator('[data-tour="match"]').getByRole("button", { name: "Join with 1 hoodie" }));
  const verify = app.dialog("Confirm it is really you");
  await expect(verify).toBeVisible();
  await press(verify.getByRole("button", { name: "Use a demo number" }));
  await press(verify.getByRole("button", { name: "Send code" }));
  await tabTo(page, verify.getByLabel("6-digit code"));
  await type(page, await app.code(verify));
  await page.keyboard.press("Enter");
  await expect(app.toast("You are in: VIT custom batch hoodie")).toBeVisible();

  // manufacturer: open the bid form, leave it with Escape, land back on the same button, then bid
  await goTo("Manufacturer");
  const open = page.getByRole("button", { name: "Bid on VIT custom batch hoodie" });
  await press(open);
  const bid = app.dialog("Place a bid");
  await expect(bid).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bid).toBeHidden();
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await tabTo(page, bid.getByLabel("Price per hoodie"));
  await page.keyboard.press("ControlOrMeta+a");
  await type(page, "590");
  await page.keyboard.press("Enter");
  await expect(app.toast("Bid placed at ₹590")).toBeVisible();

  // host: accept it
  await goTo("Admin");
  await press(page.getByRole("button", { name: /^Accept ₹590/ }));
  await press(app.dialog(/^Accept ₹590/).getByRole("button", { name: "Accept ₹590" }));
  await expect(app.toast("Accepted at ₹590")).toBeVisible();

  // buyer: pay
  await goTo("Buyer");
  await press(app.section("Your pools").getByRole("button", { name: "Review and pay" }));
  await press(app.dialog("Pay for your order").getByRole("button", { name: /^Pay ₹619\.50/ }));
  await expect(app.section("Your pools")).toContainText("Paid, simulated");
});

test("Tab goes round inside an open dialog and never behind it", async ({ app, page }) => {
  await app.open("/pools/vit-hoodie");
  await page.getByRole("button", { name: "Join this pool" }).click();
  await expect(app.dialog(/^Join: /)).toBeVisible();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => {
        const e = document.activeElement!;
        return e === document.body || !!e.closest("dialog");
      }),
    ).toBe(true);
  }
});
