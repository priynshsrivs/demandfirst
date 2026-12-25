import type { Page, Route } from "@playwright/test";
import { createSeedState } from "../../src/data/seed.ts";
import { expect, test } from "./app";

// What a phone meets when a whole room joins from one Wi-Fi. The answers are copied
// from the real server, so this runs without it. tests/live uses the real one.
type Answer = (r: Route) => Promise<void>;
const reply =
  (status: number, json: unknown): Answer =>
  (r) =>
    r.fulfill({
      status,
      json,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
const BUSY = reply(429, { code: 429, error_code: "over_request_rate_limit", msg: "Request rate limit reached" });
const CUT: Answer = (r) => r.abort();
const SEAT = {
  access_token: "header.eyJzdWIiOiIxIn0.signature",
  token_type: "bearer",
  expires_in: 3600,
  refresh_token: "r",
  user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", app_metadata: {}, user_metadata: {} },
};
const IN = reply(200, SEAT);

test("in a full room a phone waits in line, and asks for one guest account only", async ({ app, page, problems }) => {
  const answers = [BUSY, BUSY, CUT, BUSY, IN],
    asked: string[] = [];
  let guests = 0;
  await page.route("**/rest/v1/rpc/new_guest", (r) =>
    reply(200, { email: `guest-${++guests}@guest.demandfirst.invalid`, password: "x" })(r),
  );
  await page.route("**/auth/v1/token**", (r) => {
    asked.push((r.request().postDataJSON() as { email: string }).email);
    return answers[asked.length - 1](r);
  });
  await page.route("**/rest/v1/rpc/enter_workspace", (r) =>
    reply(404, { code: "DF404", message: "That code does not match an open session. Ask the host for a new one." })(r),
  );
  const line = page.getByRole("status").filter({ hasText: "You are in line" });

  await app.open("/join/ABCD2345");
  await expect(line).toBeVisible();
  await expect(page.getByText("The demo server did not answer. Check the connection and try again.")).toBeVisible({
    timeout: 15_000,
  });
  expect(asked).toHaveLength(3);

  await page.getByLabel("Session code").fill("abcd-2345");
  await page.getByRole("button", { name: "Join" }).click();
  await expect(line).toBeVisible();
  await expect(page.getByText("That code does not match an open session.", { exact: false })).toBeVisible({
    timeout: 15_000,
  });
  expect(asked).toEqual(Array(5).fill("guest-1@guest.demandfirst.invalid"));
  expect(guests).toBe(1);
  problems.length = 0; // the browser reports every refusal this test makes up
});

/** What is wrong with the top bar: words on two lines, things on top of each other, or things that stick out. */
const crooked = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector("header .sheet-w")!,
      items = [...bar.querySelectorAll("a, button")].filter((e) => e.getClientRects().length),
      name = (e: Element) => e.getAttribute("aria-label") ?? e.textContent!.trim(),
      box = (e: Element) => e.getBoundingClientRect(),
      end = box(bar).right - parseFloat(getComputedStyle(bar).paddingRight) + 8.5; // the menu button's picture lines up with the text, so its edge is 8 px further out
    const broken = (e: Element) => {
      const words = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
        lines: DOMRect[] = [];
      while (words.nextNode()) {
        if (words.currentNode.parentElement!.closest(".sr-only")) continue;
        const r = document.createRange();
        r.selectNodeContents(words.currentNode);
        lines.push(...r.getClientRects());
      }
      return lines.some((a) => lines.some((b) => b.top > a.top + a.height / 2));
    };
    return items.flatMap((e, i) => [
      ...(broken(e) ? [`${name(e)}: on two lines`] : []),
      ...(i && box(e).left < box(items[i - 1]).right - 0.5 ? [`${name(e)}: on top of ${name(items[i - 1])}`] : []),
      ...(box(e).right > end ? [`${name(e)}: sticks out by ${Math.ceil(box(e).right - end)} px`] : []),
    ]);
  });

test("the top bar fits every window, alone and in a full session", async ({ app, page }) => {
  test.skip(page.viewportSize()!.width !== 1280, "it sets its own window sizes, so once in each browser is enough");
  // Just before and just after each width where the bar changes.
  const check = async (when: string) => {
    for (const width of [320, 359, 360, 415, 416, 767, 768, 1023, 1024, 1135, 1136, 1279, 1280, 1920]) {
      await page.setViewportSize({ width, height: 700 });
      // Browsers under test draw no scrollbar. A real one takes up to 17 px, except on a phone.
      await page.evaluate(
        (px) => {
          document.documentElement.style.paddingRight = px;
        },
        width < 500 ? "" : "17px",
      );
      expect.soft(await crooked(page), `${width} px wide, ${when}`).toEqual([]);
    }
  };
  await app.open("/ai");
  await check("alone");

  // The same page for a host whose session is full. It was opened earlier, so the page goes back to it.
  const live = {
    id: "00000000-0000-4000-8000-00000000000a",
    rev: 1,
    expiresAt: Date.now() + 80_000_000,
    seat: { admin: true, buyer: true, maker: true },
    people: 80,
    codes: { buyer: "ABCD2345", maker: "EFGH2345" },
  };
  await page.route("**/rest/v1/rpc/read_state", (r) =>
    reply(200, { state: { ...createSeedState(), live }, result: null })(r),
  );
  await page.routeWebSocket(/\/realtime\//, () => {}); // connects, and says nothing
  await page.evaluate(
    ([id, seat]) => {
      localStorage.setItem("df-live", id);
      localStorage.setItem("df-live-auth", seat);
    },
    [live.id, JSON.stringify({ ...SEAT, expires_at: Math.floor(Date.now() / 1000) + SEAT.expires_in })],
  );
  await page.reload();
  await expect(page.getByRole("banner").getByRole("link", { name: /^Live session\..* 80 people$/ })).toBeVisible();
  await check("in a full session");
});
