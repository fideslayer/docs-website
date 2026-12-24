import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import GithubSlugger from "github-slugger";

const docs = new URL("../src/content/docs/", import.meta.url);

const route = (file) =>
  `/${file.replace(/\.mdx?$/, "").replace(/(^|\/)index$/, "")}/`.replace(
    /\/\/+/g,
    "/",
  );

// Strip fenced code blocks, also when indented, so example links are not checked.
const withoutFences = (text) =>
  text.replace(/^[ \t]*(```+|~~~+)[\s\S]*?^[ \t]*\1[ \t]*$/gm, "");

// Starlight builds heading ids with github-slugger, so do the same here.
const anchorsOf = (text) => {
  const ids = new Set(["_top"]);
  const slugger = new GithubSlugger();
  for (const [, heading] of text.matchAll(
    /^#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/gm,
  )) {
    const custom = heading.match(/\{#([^}]+)\}\s*$/);
    const plain = heading
      .replace(/\{#[^}]+\}\s*$/, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
    ids.add(slugger.slug(plain));
    if (custom) ids.add(custom[1]);
  }
  for (const [, id] of text.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)) {
    ids.add(id);
  }
  return ids;
};

// Inline links with or without a title, angle-bracket links, reference
// definitions (not footnotes), and JSX href attributes.
const hrefsOf = (text) =>
  [
    ...text.matchAll(
      /\]\(\s*(?:<([^>\n]+)>|([^)\s]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g,
    ),
    ...text.matchAll(/^\s{0,3}\[(?!\^)[^\]\n]+\]:\s*(?:<([^>\n]+)>|(\S+))/gm),
    ...text.matchAll(
      /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*"([^"]*)"\s*\})/g,
    ),
  ].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);

test("internal docs links resolve to a page", async () => {
  const files = (await readdir(docs, { recursive: true })).filter((f) =>
    /\.mdx?$/.test(f),
  );
  const texts = new Map();
  for (const file of files) {
    texts.set(file, withoutFences(await readFile(new URL(file, docs), "utf8")));
  }
  const routes = new Map(files.map((f) => [route(f), anchorsOf(texts.get(f))]));
  const broken = [];
  for (const file of files) {
    const page = new URL(route(file), "https://docs.invalid");
    for (const href of hrefsOf(texts.get(file))) {
      // Absolute URLs, protocol-relative links, and mailto: are out of scope.
      if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
      const url = new URL(href, page);
      // Shortcut: page routes only; asset links need a public/ lookup.
      if (/\.[a-z0-9]+$/i.test(url.pathname)) continue;
      const target = url.pathname.endsWith("/")
        ? url.pathname
        : `${url.pathname}/`;
      if (!routes.has(target)) {
        broken.push(`${file}: ${href}`);
        continue;
      }
      let fragment;
      try {
        fragment = decodeURIComponent(url.hash.slice(1));
      } catch {
        broken.push(`${file}: ${href} (malformed anchor)`);
        continue;
      }
      if (fragment && !routes.get(target).has(fragment)) {
        broken.push(`${file}: ${href} (no anchor "${fragment}")`);
      }
    }
  }
  assert.deepEqual(broken, []);
});
