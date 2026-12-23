import type { Route } from "@playwright/test";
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
const IN = reply(200, {
  access_token: "header.eyJzdWIiOiIxIn0.signature",
  token_type: "bearer",
  expires_in: 3600,
  refresh_token: "r",
  user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", app_metadata: {}, user_metadata: {} },
});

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
