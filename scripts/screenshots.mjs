// Captures the main screens into docs/screenshots using the locally installed Chrome.
// Usage: npm run build && npx vite preview --port 4173 & npm run screenshots
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:4173/";
const OUT = "docs/screenshots";
const CHROME = process.env.CHROME_PATH ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, channel: CHROME ? undefined : "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: "light" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(e.message));

const go = async (hash) => {
  await page.goto(`${BASE}#${hash}`);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(700);
};
// Sticky header and toasts repeat mid-page in full-page captures, so pin them for the shot.
const shot = async (name, fullPage = true) => {
  const style = fullPage ? await page.addStyleTag({ content: "header{position:static!important}[data-sonner-toaster]{display:none!important}" }) : null;
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  await style?.evaluate((el) => el.remove());
};

await go("/");
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("df-theme", "light"); });
await go("/");
await shot("01-landing");

await go("/pools");
await shot("02-pools");

await go("/buyer");
await page.getByRole("button", { name: /^Navy VIT hoodie/ }).click();
await page.getByRole("button", { name: "Find my pool" }).click();
await page.getByText("Matched pool").waitFor({ timeout: 60_000 });
await page.waitForTimeout(500);
await shot("03-buyer-ai-match");
await page.getByRole("button", { name: "Join this pool" }).click();
await page.getByRole("tab", { name: /commitment/ }).click();
await page.getByRole("button", { name: /Place ₹49 commitment/ }).click();
await page.getByText("You're in.").waitFor();

await go("/pools/vit-hoodie");
await shot("04-pool-detail");

await go("/maker");
await page.getByRole("button", { name: "Submit quote" }).nth(1).click();
await page.waitForTimeout(600);
await shot("05-maker-quote", false);
await page.keyboard.press("Escape");

await go("/admin");
await page.getByRole("button", { name: /Close & award/ }).first().click();
await page.getByRole("button", { name: "Run clustering" }).click();
await page.getByText(/clusters ·/).waitFor({ timeout: 60_000 });
await page.waitForTimeout(800);
await shot("06-admin");

await go("/buyer");
await page.getByRole("button", { name: /^Pay / }).first().click();
await page.waitForTimeout(600);
await shot("07-checkout", false);
await page.keyboard.press("Escape");

await go("/map");
await page.waitForTimeout(1500);
await shot("08-map");

await go("/pitch");
await shot("09-pitch");

await page.evaluate(() => localStorage.setItem("df-theme", "dark"));
await go("/pools/vit-hoodie");
await shot("10-pool-detail-dark", false);

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: "light", isMobile: true, hasTouch: true });
const m = await mobile.newPage();
await m.goto(`${BASE}#/`);
await m.waitForLoadState("networkidle");
await m.waitForTimeout(800);
await m.screenshot({ path: `${OUT}/11-mobile-landing.png` });

await browser.close();
if (errors.length) {
  console.error("Console errors:\n" + errors.join("\n"));
  process.exit(1);
}
console.log(`Saved screenshots to ${OUT}`);
