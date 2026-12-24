import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

// GitHub Pages tells browsers to keep every file for ten minutes. A new release must not wait for that.
test("someone who was here a minute ago gets a new release at once", async ({ page }) => {
  let release = "old";
  const server = createServer(async (req, res) => {
    const file = path.join("dist", new URL(req.url!, "http://localhost").pathname.replace(/\/$/, "/index.html"));
    const body = await readFile(file).catch(() => null);
    if (!body) return void res.writeHead(404).end();
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "max-age=600",
    });
    res.end(file.endsWith("index.html") ? body.toString().replace("<title>", `<title>${release} `) : body);
  }).listen(0);
  await once(server, "listening");
  const home = `http://localhost:${(server.address() as AddressInfo).port}/`;
  try {
    await page.goto(home);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 25_000 });
    await expect(page).toHaveTitle(/^old /);
    release = "new";
    await page.goto("about:blank");
    await page.goto(home);
    await expect(page).toHaveTitle(/^new /);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
