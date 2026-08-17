import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import process from "node:process";

// `astro preview` daemonizes when it has no TTY, so Playwright's webServer
// sees the launcher exit and aborts. This serves dist/ in the foreground.
const root = path.resolve(import.meta.dirname, "..");
const distribution = path.join(root, "dist");
const portFlag = process.argv.indexOf("--port");
const port = portFlag === -1 ? 4321 : Number(process.argv[portFlag + 1]);
const host = "127.0.0.1";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".pf_fragment": "application/octet-stream",
  ".pf_index": "application/octet-stream",
  ".pf_meta": "application/octet-stream",
  ".pagefind": "application/octet-stream",
};

async function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?", 1)[0]);
  const target = path.normalize(path.join(distribution, decoded));
  if (!target.startsWith(distribution)) return null;
  for (const candidate of [
    target,
    path.join(target, "index.html"),
    `${target}.html`,
  ]) {
    try {
      const stats = await stat(candidate);
      if (stats.isFile()) return candidate;
    } catch {
      // try next candidate
    }
  }
  return null;
}

const server = http.createServer(async (request, response) => {
  const file =
    (await resolveFile(request.url ?? "/")) ?? (await resolveFile("/404.html"));
  if (!file) {
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("Not found");
    return;
  }
  const status = file.endsWith(`${path.sep}404.html`) ? 404 : 200;
  response.writeHead(status, {
    "content-type":
      contentTypes[path.extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(response);
});

server.listen(port, host, () => {
  console.warn(`Serving ${distribution} at http://${host}:${port}`);
});
