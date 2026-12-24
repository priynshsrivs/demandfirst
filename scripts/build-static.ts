// Runs after `vite build`. Renders the landing page into index.html, adds the
// content security policy, and writes the service worker and host headers.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";
import { SERVER_URL } from "../src/live/config.ts";

const DIST = path.resolve("dist"),
  SSR = path.resolve("node_modules/.demandfirst-ssr"),
  BASE = "/__base__/";
const read = (f: string) => readFileSync(path.join(DIST, f), "utf8");
const write = (f: string, s: string) => writeFileSync(path.join(DIST, f), s);

const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'", // the language model is WebAssembly
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "worker-src 'self'",
  `connect-src 'self' ${SERVER_URL} ${SERVER_URL.replace("https:", "wss:")}`,
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");
const HEADERS: Record<string, string> = {
  "Content-Security-Policy": `${CSP}; frame-ancestors 'none'; upgrade-insecure-requests`,
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
};

// 1. The landing page as HTML
await build({
  base: BASE,
  logLevel: "warn",
  build: { ssr: "src/prerender.tsx", outDir: SSR, emptyOutDir: true, copyPublicDir: false },
});
const { render } = (await import(pathToFileURL(path.join(SSR, "prerender.js")).href)) as { render: () => string };
const body = render().replaceAll(BASE, "./");
rmSync(SSR, { recursive: true, force: true });
const inline = body.match(/<[^>]+ (?:style|on\w+)="[^"]*"/g);
if (inline) throw new Error(`The policy blocks inline styles and handlers, but the page has:\n${inline.join("\n")}`);
for (const [, f] of body.matchAll(/\.\/(assets\/[\w.-]+)/g)) read(f); // every picture it names must exist

// 2. index.html: policy first, then fonts early
const assets = readdirSync(path.join(DIST, "assets"));
const fonts = assets
  // The rupee signs have a file of their own (1 kB). Not every page needs them, and browsers warn about a preload nobody used.
  .filter((f) => f.endsWith(".woff2") && !f.includes("rupee"))
  .map((f) => `<link rel="preload" as="font" type="font/woff2" href="./assets/${f}" crossorigin />`);
const html = read("index.html")
  .replace(
    '<meta charset="UTF-8" />',
    `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="no-referrer" />`,
  )
  .replace("<title>", `${fonts.join("\n    ")}\n    <title>`)
  .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
if (/<script(?![^>]*\ssrc=)/.test(html)) throw new Error("index.html has an inline script, which the policy blocks.");
write("index.html", html);

// 3. Unknown addresses open the app's own "not found" screen
const home = process.env.SITE_BASE ?? "/demandfirst/";
write(
  "404.html",
  `<!doctype html><html lang="en"><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'"><meta http-equiv="refresh" content="0;url=${home}#/not-found"><title>DemandFirst</title><p><a href="${home}">Go to DemandFirst</a></p></html>\n`,
);

// 4. Offline copy: everything except the model, which the app stores when it first loads it
const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => path.relative(DIST, path.join(d.parentPath, d.name)).replaceAll("\\", "/"))
  .filter(
    (f) => !/^(model|ort)\/|^(sw\.js|404\.html|robots\.txt|og\.jpg|_headers)$|^index\.html$|\.webp$|\.txt$/.test(f),
  )
  .sort();
const version = createHash("sha256");
for (const f of [...files, "index.html"]) version.update(f).update(readFileSync(path.join(DIST, f)));
const sw = readFileSync("scripts/sw.js", "utf8")
  .replace("__VERSION__", version.digest("hex").slice(0, 12))
  .replace('["__FILES__"]', JSON.stringify(["./", ...files]));
write("sw.js", sw);

// 5. Real headers for hosts that can send them (Netlify, Cloudflare Pages). vercel.json carries the same list.
write(
  "_headers",
  `/*\n${Object.entries(HEADERS)
    .map(([k, v]) => `  ${k}: ${v}`)
    .join("\n")}\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
);
const vercel = {
  $schema: "https://openapi.vercel.sh/vercel.json",
  framework: "vite",
  buildCommand: "npm run build",
  outputDirectory: "dist",
  headers: [{ source: "/(.*)", headers: Object.entries(HEADERS).map(([key, value]) => ({ key, value })) }],
};
writeFileSync("vercel.json", `${JSON.stringify(vercel, null, 2)}\n`);

const kb = (n: number) => `${(n / 1024).toFixed(0)} kB`;
console.log(`index.html ${kb(Buffer.byteLength(html))}, ${files.length + 1} files kept offline, policy: ${CSP}`);
