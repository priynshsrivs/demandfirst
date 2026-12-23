import { expect, test } from "./app";

test("place a bid, take the lead, and see a rival answer", async ({ app, page }) => {
  await app.open("/maker");
  await page.getByRole("button", { name: "Bid on VIT custom batch hoodie" }).click();
  const d = app.dialog("Place a bid");
  await d.getByLabel("Price per hoodie").fill("643");
  await d.getByLabel("Days to deliver").fill("12");
  await d.getByLabel("What is included").fill("Embroidery <b>and</b> packing");
  await expect(d).toContainText("₹675.15");
  await d.getByRole("button", { name: "Place bid at ₹643" }).click();
  await expect(app.toast("Bid placed at ₹643")).toContainText("You rank first.");
  await expect(app.toast(/answered with ₹\d+/)).toBeVisible({ timeout: 9000 });
  await page.getByRole("link", { name: "VIT custom batch hoodie" }).first().click();
  await expect(app.bids()).toHaveCount(4);
  await expect(app.bids().filter({ hasText: "Kanchi Contract Works" })).toContainText("(you)");
  await app.nav("Manufacturer");
  await page.getByRole("button", { name: "Lower your bid on VIT custom batch hoodie" }).click();
  await app.dialog("Lower your bid").getByLabel("Price per hoodie").fill("600");
  await app.dialog("Lower your bid").getByRole("button", { name: "Lower bid at ₹600" }).click();
  await expect(app.toast("Bid placed at ₹600")).toBeVisible();
  await page.waitForTimeout(4200); // no rival can beat this one, so nothing should answer
  await expect(app.toast(/answered with/)).toHaveCount(0);
  await app.open("/pools/vit-hoodie");
  await expect(app.bids().first()).toContainText("Kanchi Contract Works");
});

test("the rules a bid has to follow, each with its reason", async ({ app, page }) => {
  await app.open("/maker");
  await page.getByRole("button", { name: "Bid on VIT custom batch hoodie" }).click();
  let d = app.dialog("Place a bid");
  const price = () => d.getByLabel("Price per hoodie"),
    days = () => d.getByLabel("Days to deliver");
  await price().fill("790");
  await expect(d).toContainText("The highest bid that fits is ₹761");
  await d.locator('button[type="submit"]').click();
  await expect(d.getByRole("alert")).toContainText(
    "With the 5% fee, ₹790 becomes ₹829.50. The ceiling is ₹800, so bid ₹761 or less.",
  );
  await price().fill("");
  await d.locator('button[type="submit"]').click();
  await expect(d.getByRole("alert")).toContainText("Enter a price in whole rupees.");
  await price().fill("700");
  await days().fill("2");
  await d.locator('button[type="submit"]').click();
  await expect(d.getByRole("alert")).toContainText("Delivery must be 3 to 60 days.");
  await days().fill("20");
  await expect(d).toContainText("Too few buyers stay at this price. The order needs 400.");
  await d.locator('button[type="submit"]').click();
  await expect(d).toBeHidden();
  await page.getByRole("button", { name: "Lower your bid on VIT custom batch hoodie" }).click();
  d = app.dialog("Lower your bid");
  await price().fill("700");
  await d.locator('button[type="submit"]').click();
  await expect(d.getByRole("alert")).toContainText("Bids only go down. Your current bid is ₹700.");
  await price().fill("690");
  await days().fill("21");
  await d.locator('button[type="submit"]').click();
  await expect(d.getByRole("alert")).toContainText("A new bid cannot be slower than your current 20 days.");
  await d.getByText("Show who stays at each price").click();
  await expect(d.getByText("Still in at that price")).toBeVisible();
  await d.getByText("Show what they asked for").click();
  await expect(d.getByRole("row", { name: /^Navy/ })).toContainText("204");
  await expect(d.getByRole("row", { name: /^XXL/ })).toContainText("33");
  await expect(d.getByText("128 named something else. This order is navy")).toBeVisible();
  await d.getByRole("button", { name: "Close" }).click();
  await expect(d).toBeHidden();
});

test("the suggested price takes first place", async ({ app, page }) => {
  await app.open("/maker");
  await page
    .getByRole("button", { name: "Bid on Insulated campus bottle" })
    .or(page.getByRole("button", { name: /^Bid on .*bottle/i }))
    .first()
    .click();
  const d = app.dialog("Place a bid");
  await d
    .getByText(/To rank first with 12-day delivery/)
    .getByRole("button")
    .click();
  await expect(d.getByText("#1", { exact: true })).toBeVisible();
});

test("winning and losing are both shown once decided", async ({ app, page }) => {
  await app.open("/maker");
  await page.getByRole("button", { name: "Bid on VIT custom batch hoodie" }).click();
  await app.dialog("Place a bid").getByLabel("Price per hoodie").fill("590");
  await app.dialog("Place a bid").locator('button[type="submit"]').click();
  await expect(app.toast("Bid placed at ₹590")).toBeVisible();
  await app.award();
  await app.nav("Manufacturer");
  await expect(app.section("Decided")).toContainText("You won VIT custom batch hoodie");
  await expect(app.section("Decided")).toContainText("₹2,95,000");
});
