// Serves dist/ the way the real hosts do, for tests:
//   node scripts/serve.ts [port] [--headers]
// Under /demandfirst/, like GitHub Pages. --headers adds the security headers
// from dist/_headers, as a host such as Netlify or Cloudflare Pages would.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const port = Number(process.argv[2] ?? 4173),
  BASE = "/demandfirst/",
  DIST = path.resolve("dist");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};
const extra = process.argv.includes("--headers")
  ? readFileSync(path.join(DIST, "_headers"), "utf8")
      .split("\n\n")[0]
      .split("\n")
      .slice(1)
      .map((l) => {
        const i = l.indexOf(":");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as const;
      })
      .filter(([k, v]) => k && v)
  : [];

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/" || url.pathname === BASE.slice(0, -1)) {
    res.writeHead(302, { location: BASE }).end();
    return;
  }
  const wanted = path.normalize(path.join(DIST, decodeURIComponent(url.pathname.slice(BASE.length - 1)) || "/"));
  let file = wanted.endsWith(path.sep) ? path.join(wanted, "index.html") : wanted,
    status = 200;
  if (!url.pathname.startsWith(BASE) || !file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) {
    file = path.join(DIST, "404.html");
    status = 404;
  }
  for (const [k, v] of extra)
    if (!/^Strict-Transport/.test(k)) res.setHeader(k, v.replace("; upgrade-insecure-requests", ""));
  res.writeHead(status, {
    "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
    "content-length": statSync(file).size,
    "cache-control": "max-age=0",
  });
  if (req.method === "HEAD") res.end();
  else createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}${BASE}`));
