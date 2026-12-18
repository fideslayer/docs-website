import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const searchComponent = new URL(
  "../src/components/Search.astro",
  import.meta.url,
);

// The header search button's markup comes from our local copy of Starlight's Search
// component. axe-core 4.14's `label-content-name-mismatch` rule requires the tokenized
// visible text of the button to be contained in the tokenized accessible name, and it
// tokenizes adjacent inline text without inserting whitespace between elements. Guard the
// two properties the fix relies on so a future component refresh cannot silently
// reintroduce the violation.
test("search button accessible name includes its visible text tokens", async () => {
  const source = await readFile(searchComponent, "utf8");

  const button = source.match(/<button\s+data-open-modal[\s\S]*?>/)?.[0];
  assert.ok(button, "search trigger button not found");

  // The accessible name must be built from the same translations that render the visible
  // text, and must include the shortcut hint, not just the bare label.
  const labelAttribute = button.match(/aria-label=\{`[^`]*`\}/)?.[0];
  assert.ok(labelAttribute, "search button has an aria-label");
  assert.match(labelAttribute, /t\('search\.label'\)/);
  assert.match(labelAttribute, /t\('search\.ctrlKey'\)/);
  assert.match(labelAttribute, /K/);

  // The visible "Search" label, the platform-key kbd, and the "K" kbd must be separated
  // by explicit whitespace so tokenization yields "search", "ctrl", "k" individually.
  assert.match(
    source,
    /t\('search\.label'\)\}<\/span>\{' '\}\s*<kbd/,
    "no whitespace between the visible label and the shortcut kbd group",
  );
  assert.match(
    source,
    /t\('search\.ctrlKey'\)\}<\/kbd>\{' '\}/,
    "no whitespace between the platform-key and 'K' kbds",
  );
});

test("search button keeps the Apple shortcut branch's accessible name in sync", async () => {
  const source = await readFile(searchComponent, "utf8");

  // The inline script swaps the platform key to ⌘ on Apple devices and cannot use Astro
  // expressions, so it must read the visible label from data-search-label and rebuild
  // the aria-label from it.
  assert.match(source, /data-search-label=\{[^}]*t\('search\.label'\)[^}]*\}/);
  assert.match(source, /dataset\.searchLabel/);
  assert.match(source, /setAttribute\('aria-label',/);
});
