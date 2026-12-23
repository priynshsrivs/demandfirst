import { chromium, test, webkit, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { App, expect, watch } from "../e2e/app";

// The real server and two or three separate browsers: a laptop in Chromium and
// phones in WebKit and Chromium. Nothing here is faked except the text message.
test.describe.configure({ mode: "serial" });

const LAPTOP: BrowserContextOptions = { viewport: { width: 1366, height: 768 }, colorScheme: "light" };
const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
};
let chrome: Browser, safari: Browser;
const problems: string[] = [];
test.beforeAll(async () => {
  [chrome, safari] = await Promise.all([chromium.launch(), webkit.launch()]);
});
test.afterAll(async () => {
  await Promise.all([chrome.close(), safari.close()]);
});

let laptop: App,
  mill: App,
  student: App,
  makerCode = "",
  buyerCode = "";
async function device(browser: Browser, name: string, options: BrowserContextOptions, baseURL: string) {
  const page = await (await browser.newContext({ ...options, baseURL, serviceWorkers: "block" })).newPage();
  watch(page, problems, `${name} `);
  return new App(page);
}
const top = (a: App) => a.bids().first();
const buyers = (p: Page, n: number) =>
  expect(p.getByText(String(n), { exact: true }).first()).toBeVisible({ timeout: 12_000 });

test("a host opens a session and two phones scan their way in", async ({ baseURL }) => {
  [laptop, mill, student] = await Promise.all([
    device(chrome, "laptop", LAPTOP, baseURL!),
    device(safari, "mill's phone", PHONE, baseURL!),
    device(chrome, "student's phone", PHONE, baseURL!),
  ]);
  await laptop.open("/live");
  await laptop.page.getByRole("button", { name: "Start a shared session" }).click();
  await expect(laptop.page.getByRole("heading", { level: 1 })).toHaveText("Scan to join", { timeout: 20_000 });
  const links = await laptop.page
    .getByRole("img", { name: /^Square code that opens/ })
    .evaluateAll((all) => all.map((x) => x.getAttribute("aria-label")!.split("opens ")[1]));
  [buyerCode, makerCode] = links.map((l) => l.split("/join/")[1]);
  expect(links.every((l) => /^https:\/\/priynshsrivs\.github\.io\/demandfirst\/#\/join\/[A-Z2-9]{8}$/.test(l))).toBe(
    true,
  );
  await Promise.all([mill.page.goto(`#/join/${makerCode}`), student.page.goto(`#/join/${buyerCode}`)]);
  await expect(mill.page).toHaveURL(/#\/maker$/, { timeout: 20_000 });
  await expect(student.page).toHaveURL(/#\/pools\/vit-hoodie$/, { timeout: 20_000 });
  await expect(mill.page.getByText(/You are .+ of .+, rated/)).toBeVisible();
  await expect(laptop.page.getByText(/3 people here/)).toBeVisible({ timeout: 12_000 });
  await expect(laptop.page.getByText("Changes arrive at once", { exact: true })).toBeVisible({ timeout: 25_000 });
});

test("a bid on one phone moves the ranking on the laptop", async () => {
  await laptop.open("/pools/vit-hoodie");
  await expect(top(laptop)).toContainText("Tiruppur Knit Co.");
  await mill.page.getByRole("button", { name: "Bid on VIT custom batch hoodie" }).click();
  const d = mill.dialog("Place a bid");
  await d.getByLabel("Price per hoodie").fill("600");
  await d.getByLabel("Days to deliver").fill("12");
  const sent = Date.now();
  await d.getByRole("button", { name: "Place bid at ₹600" }).click();
  await expect(top(laptop)).toContainText("₹600", { timeout: 10_000 });
  console.log(`The laptop showed the phone's bid ${Date.now() - sent} ms after the tap.`);
  await expect(laptop.toast(/bid ₹600/)).toBeVisible();
  await expect(mill.bids()).toHaveCount(0); // the phone is still on its own screen
});

test("a buyer on another phone is counted on the laptop, once", async () => {
  await buyers(laptop.page, 500);
  await student.page.getByRole("button", { name: "Join this pool" }).click();
  await student
    .dialog(/^Join: /)
    .getByLabel("Size")
    .selectOption("M");
  await student
    .dialog(/^Join: /)
    .getByRole("button", { name: "Continue" })
    .click();
  await student.confirmPhone();
  await expect(student.page.getByText("You are in this pool.")).toBeVisible();
  await buyers(laptop.page, 501);
  // a refresh keeps the seat, and nobody can take a second one
  await student.page.reload();
  await expect(student.page.getByText("You are in this pool.")).toBeVisible({ timeout: 15_000 });
  await expect(student.page.getByRole("button", { name: "Join this pool" })).toHaveCount(0);
});

test("each seat sees only what belongs to it", async () => {
  await student.open("/admin");
  await expect(student.page.getByText("You can look, but only the host can accept a bid.")).toBeVisible();
  await expect(student.page.getByRole("button", { name: /^Accept ₹/ })).toHaveCount(0);
  await expect(student.page.getByRole("button", { name: "Reset demo" })).toHaveCount(0);
  await student.open("/maker");
  await expect(student.page.getByText("Only manufacturers can bid.")).toBeVisible();
  await expect(student.page.getByRole("button", { name: /^Bid on/ })).toHaveCount(0);
  await mill.open("/buyer");
  await expect(mill.page.getByText("Only buyers can post demands and join pools.")).toBeVisible();
  await student.open("/live");
  await expect(student.page.getByRole("heading", { level: 1 })).toHaveText("You are in a shared session");
  await expect(student.page.getByRole("img", { name: /^Square code/ })).toHaveCount(0);
  await expect(student.page.getByRole("button", { name: "Reset for everyone" })).toHaveCount(0);
});

test("a phone that loses its connection catches up", async () => {
  await student.open("/pools/vit-hoodie");
  await student.page.context().setOffline(true);
  await mill.open("/maker");
  await mill.page.getByRole("button", { name: "Lower your bid on VIT custom batch hoodie" }).click();
  await mill.dialog("Lower your bid").getByLabel("Price per hoodie").fill("590");
  await mill.dialog("Lower your bid").getByRole("button", { name: "Lower bid at ₹590" }).click();
  await expect(top(laptop)).toContainText("₹590", { timeout: 10_000 });
  await expect(top(student)).toContainText("₹600");
  problems.splice(0).forEach((p) => {
    if (!/student's phone .*(ERR_INTERNET_DISCONNECTED|WebSocket)/.test(p)) problems.push(p);
  }); // being offline shows in the console
  await student.page.context().setOffline(false);
  await expect(top(student)).toContainText("₹590", { timeout: 15_000 });
});

test("the guided demo can run in the middle of a session", async () => {
  await laptop.page.getByRole("banner").getByRole("button", { name: "Run the demo" }).click();
  const bar = laptop.page.getByRole("region", { name: "Guided demo" });
  for (let i = 0; i < 6; i++) await bar.getByRole("button", { name: "Next" }).click();
  await expect(top(laptop)).toContainText("₹610"); // the story's own data
  await bar.getByRole("button", { name: "End the demo" }).click();
  await expect(top(laptop)).toContainText("₹590"); // and the session's again
});

test("the host accepts, and the buyer pays on the phone", async () => {
  await laptop.open("/admin");
  await laptop.page.getByRole("button", { name: /^Accept ₹590 for VIT/ }).click();
  await laptop
    .dialog(/^Accept ₹590/)
    .getByRole("button", { name: "Accept ₹590" })
    .click();
  await expect(laptop.toast("Accepted at ₹590")).toBeVisible();
  await student.open("/buyer");
  await expect(student.section("Your pools")).toContainText("Accepted at ₹590. You pay ₹619.50, fee included.", {
    timeout: 12_000,
  });
  await student.section("Your pools").getByRole("button", { name: "Review and pay" }).click();
  await student.dialog("Pay for your order").getByRole("button", { name: "Pay ₹619.50, simulated" }).click();
  await expect(student.section("Your pools")).toContainText("Paid, simulated");
  await mill.open("/maker");
  await expect(mill.section("Decided")).toContainText("You won VIT custom batch hoodie");
});

test("every attack from the page is refused, for the host and for a guest who has paid", async () => {
  const expected = problems.length;
  for (const [who, n] of [
    [laptop, 8],
    [student, 9],
  ] as const) {
    await who.open("/live");
    await who.page.getByRole("button", { name: `Send all ${n}` }).click();
    await expect(who.page.getByText(`All ${n} refused.`)).toBeVisible({ timeout: 30_000 });
    await expect(who.page.getByText(/^Refused, 4\d\d/)).toHaveCount(n);
  }
  expect(problems.splice(expected).every((p) => /\b4\d\d\b/.test(p))).toBe(true); // refusals show in the console
});

test("reset for everyone, then leave", async () => {
  await laptop.page.getByRole("button", { name: "Reset for everyone" }).click();
  await expect(laptop.toast("Demo reset")).toBeVisible();
  await student.open("/pools/vit-hoodie");
  await buyers(student.page, 500);
  await expect(student.page.getByRole("button", { name: "Join this pool" })).toBeVisible();
  await student.open("/live");
  await student.page.getByRole("button", { name: "Leave" }).click();
  await expect(student.page.getByRole("button", { name: "Start a shared session" })).toBeVisible();
  // a wrong code says so, and the right one still works
  await student.page.getByLabel("Session code").fill("abc");
  await student.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(student.page.getByText("A code has 8 letters and numbers.")).toBeVisible();
  await student.page.getByLabel("Session code").fill("wxyz-2345");
  const before = problems.length;
  await student.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(
    student.page.getByText("That code does not match an open session. Ask the host for a new one."),
  ).toBeVisible({ timeout: 15_000 });
  problems.splice(before);
  await student.page.getByLabel("Session code").fill(`${makerCode.slice(0, 4)}-${makerCode.slice(4)}`.toLowerCase());
  await student.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(student.page).toHaveURL(/#\/(maker|pools\/vit-hoodie)$/, { timeout: 15_000 });
});

test("nothing went wrong in any console", () => {
  expect(problems).toEqual([]);
});
