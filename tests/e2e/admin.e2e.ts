import { expect, fits, settled, test } from "./app";

test("accept the winning bid and see every number follow from it", async ({ app, page }) => {
  await app.open("/admin");
  const row = app.section("Accept a bid").getByRole("row", { name: /VIT custom batch hoodie/ });
  await expect(row).toContainText("₹610");
  await row.getByRole("button", { name: /^Accept ₹610/ }).click();
  const d = app.dialog("Accept ₹610 from Tiruppur Knit Co.?");
  await expect(d.getByRole("row", { name: /₹720/ })).toContainText("Too few, needs 400");
  await expect(d.getByRole("row", { name: /₹610/ })).toContainText("Wins");
  await expect(d).toContainText("500 buyers will each owe ₹640.50. Our fee is ₹15,250.");
  await d.getByRole("button", { name: "Not yet" }).click();
  await expect(d).toBeHidden();
  await row.getByRole("button", { name: /^Accept ₹610/ }).click();
  await d.getByRole("button", { name: "Accept ₹610" }).click();
  await expect(app.toast("Accepted at ₹610")).toBeVisible();
  await expect(row).toContainText("Accepted");
  await expect(page.getByText("₹3,05,000")).toBeVisible();
  await expect(page.getByText("₹15,250")).toBeVisible();
  await expect(app.section("Activity")).toContainText(
    "Tiruppur Knit Co. won VIT custom batch hoodie at ₹610 for 500 hoodies",
  );
  await app.open("/pools/vit-hoodie");
  await expect(app.bids().first()).toContainText("Accepted.");
  await fits(page);
  await expect(page.getByRole("button", { name: "Join this pool" })).toHaveCount(0);
});

test("a total that jumps as it changes never pushes a small phone sideways", async ({ app, page }) => {
  test.skip(page.viewportSize()!.width > 500, "only a phone is narrow enough");
  await page.setViewportSize({ width: 320, height: 640 });
  await app.joinHoodie();
  // For a moment the new number is a third larger, so every frame is measured.
  await page.evaluate(() => {
    const root = document.documentElement;
    (function look(most: number) {
      root.dataset.most = String(Math.max(most, root.scrollWidth - root.clientWidth));
      requestAnimationFrame(() => look(Number(root.dataset.most)));
    })(0);
  });
  await app.award();
  await expect(page.getByText("₹15,280.50")).toBeVisible(); // 501 buyers: the longest number so far
  await settled(page);
  expect(await page.evaluate(() => document.documentElement.dataset.most)).toBe("0");
  await fits(page);
});

test("a pool below its target has nothing to accept", async ({ app }) => {
  await app.open("/admin");
  await expect(app.section("Accept a bid").getByRole("row", { name: /keyboard/i })).toContainText(
    "117 more verified buyers needed",
  );
  await expect(app.section("Not counted").getByRole("row", { name: /VIT custom batch hoodie/ })).toContainText(
    /12\s*5/,
  );
});

test("reset puts everything back in one click", async ({ app, page }) => {
  await app.joinHoodie();
  await app.award();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(app.toast("Demo reset")).toBeVisible();
  await expect(app.section("Accept a bid").getByRole("button", { name: /^Accept ₹610 for VIT/ })).toBeVisible();
  await app.nav("Buyer");
  await expect(app.section("Your pools")).toContainText("You have not joined a pool yet");
  await app.open("/pools/vit-hoodie");
  await expect(page.getByText("500", { exact: true }).first()).toBeVisible();
  await expect(app.bids()).toHaveCount(3);
});

test("regroup every message with the real model", async ({ app, page }) => {
  test.setTimeout(90_000);
  await app.open("/admin");
  await page.getByRole("button", { name: "Group all 1,735 messages" }).click();
  await expect(page.getByText(/1,735 messages became/)).toBeVisible({ timeout: 75_000 });
  const groups = page.getByRole("table", { name: "Groups found, largest first" });
  for (const product of ["notebook", "hoodie", "bottle"]) await expect(groups).toContainText(product);
  await fits(page);
  await page.getByLabel(/Threshold/).fill("0.4");
  await expect(page.getByText("0.40", { exact: true })).toBeVisible();
});

test("two tabs of one browser stay in step", async ({ app, page, context }) => {
  const other = await context.newPage();
  await other.goto("#/pools/vit-hoodie");
  await expect(other.getByRole("button", { name: "Join this pool" })).toBeVisible();
  await app.award();
  await expect(other.getByRole("button", { name: "Join this pool" })).toHaveCount(0);
  await expect(other.getByText("accepted bid")).toBeVisible();
  await page.close();
});
