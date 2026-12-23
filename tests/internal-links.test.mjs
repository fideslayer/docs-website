import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const docs = new URL("../src/content/docs/", import.meta.url);

const route = (file) =>
  `/${file.replace(/\.mdx?$/, "").replace(/(^|\/)index$/, "")}/`.replace(
    /\/\/+/g,
    "/",
  );

test("internal docs links resolve to a page", async () => {
  const files = (await readdir(docs, { recursive: true })).filter((f) =>
    /\.mdx?$/.test(f),
  );
  const routes = new Set(files.map(route));
  const broken = [];
  for (const file of files) {
    const page = new URL(route(file), "https://docs.invalid");
    const text = await readFile(new URL(file, docs), "utf8");
    for (const [, href] of text.matchAll(/\]\(([./][^)\s]*)\)/g)) {
      if (href.startsWith("//")) continue;
      const { pathname } = new URL(href, page);
      // ponytail: page routes only; asset links would need a public/ lookup
      if (/\.[a-z0-9]+$/i.test(pathname)) continue;
      const target = pathname.endsWith("/") ? pathname : `${pathname}/`;
      if (!routes.has(target)) broken.push(`${file}: ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});
