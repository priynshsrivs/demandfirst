import { expect, test } from "./app";

// What people type when they are testing us: refusals, other scripts, emoji, two products at once.
const HINDI = "मुझे हुडी चाहिए",
  LETTERS = /We can only read English letters so far/,
  WORDS = "Write what you want in a few words.";

test("the AI page: a refusal goes nowhere, and says what would change that", async ({ app, page }) => {
  await app.open("/ai");
  const ask = async (text: string) => {
    await page.getByLabel("Type any demand").fill(text);
    await page.getByRole("button", { name: "See where it goes" }).click();
  };
  const area = page.locator('[data-tour="try"]');
  await ask("I hate hoodies");
  await expect(area.getByText("Goes nowhere. You turned down a hoodie.")).toBeVisible({ timeout: 25_000 });
  await expect(area.getByText(/similar to the average demand in the closest pool, /)).toBeVisible();
  await expect(area.locator("dl")).toContainText("Turned downhoodie");
  await expect(area.getByRole("listitem").filter({ hasText: "If you did want a hoodie" })).toContainText(
    "matches VIT custom batch hoodie",
  );

  // turning one thing down and asking for another is a request, not a refusal
  await ask("not a t-shirt, a hoodie");
  await expect(area.getByText("Goes to the VIT custom batch hoodie pool.")).toBeVisible();
  await ask("paani ki botal");
  await expect(area.getByText(/^Goes to the .*bottle.* pool\.$/i)).toBeVisible();
  await ask("hoodie and a bottle");
  await expect(area.getByText("You also named a bottle.")).toBeVisible();

  // an unreadable message replaces the last answer instead of leaving it on screen
  await ask(HINDI);
  await expect(area.getByText(LETTERS)).toBeVisible();
  await expect(area.getByText(/^Goes /)).toHaveCount(0);
  await ask("🧥");
  await expect(area.getByText(WORDS)).toBeVisible();
  await ask("hoodie chahiye");
  await expect(area.getByText("Goes to the VIT custom batch hoodie pool.")).toBeVisible();
  await expect(area.getByText(WORDS)).toHaveCount(0);
});

test("the map: refusals and unreadable messages are explained, not placed in a pool", async ({ app, page }) => {
  await app.open("/map");
  const ask = async (text: string) => {
    await page.getByLabel("Your message").fill(text);
    await page.getByRole("button", { name: "Put it on the map" }).click();
  };
  await ask("hoodie nahi chahiye");
  await expect(page.getByText("No pool fits. You turned down a hoodie")).toBeVisible({ timeout: 25_000 });
  await ask(HINDI);
  await expect(page.getByText(LETTERS)).toBeVisible();
  await expect(page.getByLabel("Your message")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/No pool fits|It joins/)).toHaveCount(0);
});

test("the buyer page: a refusal cannot open a pool, and other scripts stay in the form", async ({ app, page }) => {
  await app.open("/buyer");
  await app.demand("I hate hoodies", 700);
  const match = page.locator('[data-tour="match"]');
  await expect(match).toContainText("That is what you do not want.");
  await expect(match).toContainText("You turned down a hoodie and named nothing else.");
  await expect(match.getByRole("button", { name: "Start a pool" })).toHaveCount(0);
  await expect(match.getByRole("button", { name: /^Join/ })).toHaveCount(0);

  const box = page.getByRole("textbox", { name: "Your demand" }),
    send = page.getByRole("button", { name: "Find who else wants it" });
  await box.fill(HINDI);
  await send.click();
  await expect(page.getByText(LETTERS)).toBeVisible();
  await expect(box).toBeFocused();

  await box.fill("college hoodie and a steel bottle");
  await send.click();
  await expect(match).toContainText("You also named a bottle.");
  await expect(match.getByRole("button", { name: "Join with 1 hoodie" })).toBeVisible();
});
