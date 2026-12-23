import { expect, test } from "./app";

test("write a demand, match, confirm by text message, join, and pay after the award", async ({ app, page }) => {
  await app.open("/buyer");
  await app.demand("Navy VIT hoodie with embroidered logo, size L, under ₹800", 800);
  const match = page.locator('[data-tour="match"]');
  await expect(match).toContainText("500 people want this too.");
  await expect(match).toContainText("you would pay ₹640.50");
  await match.getByRole("button", { name: "Join with 1 hoodie" }).click();
  await app.confirmPhone();
  await expect(app.toast("You are in: VIT custom batch hoodie")).toBeVisible();
  await expect(match).toContainText("501 people want this too.");
  // the number itself is gone; only its last two digits may be kept
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(kept).not.toMatch(/98765\s?43210/);
  await expect(app.section("Your pools")).toContainText("Counted. Waiting for a bid to be accepted.");

  await app.award();
  await app.nav("Buyer");
  const mine = app.section("Your pools");
  await expect(mine).toContainText("Accepted at ₹610. You pay ₹640.50, fee included.");
  await mine.getByRole("button", { name: "Review and pay" }).click();
  const pay = app.dialog("Pay for your order");
  await expect(pay).toContainText("₹30.50");
  await expect(pay).toContainText("no money moves");
  await pay.getByRole("button", { name: "Pay ₹640.50, simulated" }).click();
  await expect(mine).toContainText("Paid, simulated");
  await expect(mine).toContainText(/DEMO-|DF-/);
  // still there after a refresh, and never due twice
  await page.reload();
  await expect(mine).toContainText("Paid, simulated");
  await expect(mine.getByRole("button", { name: "Review and pay" })).toHaveCount(0);
});

test("asked for black, the order is navy: said before joining, and a size is needed", async ({ app, page }) => {
  await app.open("/buyer");
  await app.demand("black VIT hoodie with a hood", 800);
  const match = page.locator('[data-tour="match"]'),
    join = match.getByRole("button", { name: "Join with 1 hoodie" });
  await expect(match).toContainText("You asked for black. This order is navy.");
  await join.click();
  await expect(match).toContainText("Choose a size.");
  await expect(match.getByLabel("Size")).toBeFocused();
  await match.getByLabel("Size").selectOption("XL");
  await join.click();
  await app.confirmPhone();
  await expect(app.toast("You are in: VIT custom batch hoodie")).toBeVisible();
  await expect(match).toContainText("You are in this pool");
  await expect(match).not.toContainText("start a pool of your own");
  await expect(app.section("Your pools")).toContainText("1 hoodie, size XL, to VIT Vellore, at most ₹800 each");
});

test("asked for maroon, the order is navy: start a pool of your own instead", async ({ app, page }) => {
  await app.open("/buyer");
  await app.demand("Maroon hoodie for our batch, size M", 800);
  const match = page.locator('[data-tour="match"]');
  await expect(match.getByLabel("Size")).toHaveCount(0); // it is in the message
  await match.getByRole("button", { name: "start a pool of your own" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Maroon hoodie for our batch");
  await expect(page.getByText("You are in this pool.")).toBeVisible();
});

test("turning navy down is read as that, and an accessory is not the product", async ({ app, page }) => {
  await app.open("/buyer");
  const match = page.locator('[data-tour="match"]');
  await app.demand("Warm hoodie, but not navy, size L", 800);
  await expect(match).toContainText("You asked for any colour but navy. This order is navy.");
  await app.demand("Any colour except black, hoodie, size L", 800);
  await expect(match).toContainText("500 people want this too.");
  await expect(match).not.toContainText("You asked for");
  await app.demand("Keyboard cleaning kit", 300);
  await expect(match).toContainText("You are the first to ask.");
  await app.demand("Crewneck sweatshirt without a hood, size M", 700);
  await expect(match).toContainText("You are the first to ask.");
  await match.getByRole("button", { name: "Start a pool" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Crewneck sweatshirt without a hood/);
});

test("nobody wants it yet: start a pool", async ({ app, page }) => {
  await app.open("/buyer");
  await app.demand("Foldable study lamp with USB charging for hostel rooms", 900);
  const match = page.locator('[data-tour="match"]');
  await expect(match).toContainText("You are the first to ask.");
  await match.getByRole("button", { name: "Start a pool" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Foldable study lamp/);
  await expect(page.getByText("No bids yet")).toBeVisible();
  await expect(app.section("Price guide")).toContainText("Nobody has costed this yet.");
  await expect(page.getByText("You are in this pool.")).toBeVisible();
  await app.nav("Buyer");
  await expect(app.section("Your pools")).toContainText("Listed, but not counted yet.");
});

test("every mistake in the form gets its own message", async ({ app, page }) => {
  await app.open("/buyer");
  const send = page.getByRole("button", { name: "Find who else wants it" });
  await send.click();
  await expect(page.getByText("Write what you want in a few words.")).toBeVisible();
  await expect(page.getByText("Enter whole rupees, ₹10 or more.")).toBeVisible();
  await expect(page.getByLabel("Your demand")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Your demand")).toBeFocused(); // the first mistake is where typing goes next
  await page.getByLabel("Your demand").fill("hoodie below 750");
  await page.getByRole("button", { name: "Use ₹750 from your text" }).click();
  await expect(page.getByLabel("Most you would pay, each")).toHaveValue("750");
  await page.getByLabel("Most you would pay, each").fill("9");
  await send.click();
  await expect(page.getByLabel("Most you would pay, each")).toBeFocused();
  await expect(page.getByText("Enter whole rupees, ₹10 or more.")).toBeVisible();
  await page.getByLabel("Most you would pay, each").fill("999999");
  await send.click();
  await expect(page.getByText("from ₹10 to ₹2,00,000")).toBeVisible();
  await page.getByLabel("Most you would pay, each").fill("7a5.0b");
  await expect(page.getByLabel("Most you would pay, each")).toHaveValue("750");
});

test("confirming a phone: wrong number, wrong code, then too many tries", async ({ app, page }) => {
  await app.open("/pools/vit-hoodie");
  await page.getByRole("button", { name: "Join this pool" }).click();
  const join = app.dialog(/^Join: /);
  await join.getByRole("button", { name: "Continue" }).click();
  await expect(join).toContainText("Choose a size.");
  await expect(join.getByLabel("Size")).toBeFocused();
  await join.getByLabel("Size").selectOption("M");
  await expect(join).not.toContainText("Choose a size.");
  await join.getByLabel(/Most you would pay/).fill("abc");
  await join.getByRole("button", { name: "Continue" }).click();
  await expect(join).toContainText("Enter the most you would pay per unit");
  await join.getByLabel(/Most you would pay/).fill("800");
  await join.getByRole("button", { name: "Continue" }).click();
  const d = app.dialog("Confirm it is really you");
  await d.getByLabel("Mobile number").fill("12345");
  await d.getByRole("button", { name: "Send code" }).click();
  await expect(d).toContainText("Enter a 10-digit Indian mobile number.");
  await d.getByRole("button", { name: "Use a demo number" }).click();
  await d.getByRole("button", { name: "Send code" }).click();
  const code = await app.code(d),
    wrong = code === "000000" ? "111111" : "000000";
  await d.getByLabel("6-digit code").fill(wrong);
  for (let i = 0; i < 5; i++) await d.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(d).toContainText("That code does not match.");
  await d.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(d).toContainText(/Too many tries|expired/);
  await d.getByRole("button", { name: "Use another number" }).click();
  await app.confirmPhone();
  await expect(page.getByText("You are in this pool.")).toBeVisible();
});

test("join without confirming: listed, not counted, then confirm later", async ({ app, page }) => {
  await app.open("/pools/vit-hoodie");
  await page.getByRole("button", { name: "Join this pool" }).click();
  await app
    .dialog(/^Join: /)
    .getByLabel("Size")
    .selectOption("S");
  await app
    .dialog(/^Join: /)
    .getByRole("button", { name: "Continue" })
    .click();
  await app.dialog("Confirm it is really you").getByRole("button", { name: "Join without confirming" }).click();
  await expect(app.toast("Listed, not counted")).toBeVisible();
  const counted = app.section("Who is counted");
  await expect(counted.getByRole("row", { name: /Phone not confirmed/ })).toContainText("13");
  await expect(page.getByText("500", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "See your order" }).click();
  await app.section("Your pools").getByRole("button", { name: "Confirm it is you" }).click();
  await app.confirmPhone();
  await expect(app.section("Your pools")).toContainText("Counted. Waiting for a bid to be accepted.");
  await app.open("/pools/vit-hoodie");
  await expect(counted.getByRole("row", { name: /Phone not confirmed/ })).toContainText("12");
  await expect(counted.getByRole("row", { name: /Confirmed by phone/ })).toContainText("Yes");
  await expect(page.getByText("501", { exact: true }).first()).toBeVisible();
});

test("the ₹49 commitment, simulated, and two hoodies", async ({ app, page }) => {
  await app.open("/pools/vit-hoodie");
  await page.getByRole("button", { name: "Join this pool" }).click();
  const join = app.dialog(/^Join: /);
  await join.getByLabel("Size").selectOption("XXL");
  await join.getByLabel("Quantity").selectOption("2");
  await join.getByRole("button", { name: "Continue" }).click();
  const d = app.dialog("Confirm it is really you");
  await d.getByText("₹49 commitment").click();
  await expect(d).toContainText("No card, no UPI and no money moves.");
  await d.getByRole("button", { name: "Commit ₹49, simulated" }).click();
  await expect(app.toast("You are in")).toBeVisible();
  await expect(page.getByText("502", { exact: true }).first()).toBeVisible();
  await app.award();
  await app.nav("Buyer");
  await expect(app.section("Your pools")).toContainText("2 hoodies, size XXL, to VIT Vellore, at most ₹800 each");
  await app.section("Your pools").getByRole("button", { name: "Review and pay" }).click();
  await app.dialog("Pay for your order").getByRole("button", { name: "Pay ₹1,281, simulated" }).click();
  await expect(app.section("Your pools")).toContainText("Your ₹49 commitment is returned.");
});

test("a price above your limit releases you, and you owe nothing", async ({ app }) => {
  await app.joinHoodie(620);
  await app.award();
  await app.nav("Buyer");
  await expect(app.section("Your pools")).toContainText("You are released and owe nothing.");
});

test("a limit far below any real price is listed but not counted", async ({ app, page }) => {
  await app.joinHoodie(50);
  await expect(app.toast("Listed, not counted")).toBeVisible();
  await expect(app.section("Who is counted").getByRole("row", { name: /^Flagged/ })).toContainText("6");
  await expect(page.getByText("500", { exact: true }).first()).toBeVisible();
});

test("example messages, reasons and what-ifs", async ({ app, page }) => {
  await app.open("/buyer");
  await page.getByRole("button", { name: /garam pullover chahiye/ }).click();
  const match = page.locator('[data-tour="match"]');
  await expect(match).toBeVisible({ timeout: 25_000 });
  await expect(match).toContainText("500 people want this too.");
  await expect(match.getByRole("row", { name: /^Score/ })).toContainText("needs 0.36 to match");
  await expect(match.getByText(/^If /).first()).toBeVisible();
  await expect(match.getByRole("img", { name: /Your demand lands among the hoodies/ })).toBeVisible();
});
