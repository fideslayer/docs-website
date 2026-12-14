import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const styles = new URL("../src/styles/", import.meta.url);

test("docs consume the generated Starlight theme adapter", async () => {
  const css = await readFile(new URL("custom.css", styles), "utf8");
  const adapter = "../../design-system/build/starlight/themes.css";
  assert.match(
    css,
    /@import\s+"\.\.\/\.\.\/design-system\/build\/starlight\/themes\.css"\s*;/,
  );
  await readFile(new URL(adapter, styles), "utf8");
  const config = await readFile(
    new URL("../astro.config.mjs", import.meta.url),
    "utf8",
  );
  assert.match(config, /customCss:\s*\["\.\/src\/styles\/custom\.css"\]/);
});

test("Expressive Code overrides point at variables that resolve", async () => {
  const config = await readFile(
    new URL("../astro.config.mjs", import.meta.url),
    "utf8",
  );
  const block = config.match(/expressiveCode:\s*\{[\s\S]*?\n {6}\},/)?.[0];
  assert.ok(block, "expressiveCode block not found in astro.config.mjs");
  const buildDir = new URL("../../design-system/build/", styles);
  const built = (await readdir(buildDir, { recursive: true })).filter((name) =>
    name.endsWith(".css"),
  );
  const declared = (
    await Promise.all(
      [
        ...built.map((name) => new URL(name, buildDir)),
        new URL("custom.css", styles),
      ].map((url) => readFile(url, "utf8")),
    )
  ).join("\n");
  for (const [, name] of block.matchAll(/var\((--[\w-]+)\)/g)) {
    assert.match(
      declared,
      new RegExp(`${name}\\s*:`),
      `${name} is not declared`,
    );
  }
});

test("custom styles do not own Starlight colors or hex palettes", async () => {
  const files = await readdir(styles, { recursive: true });
  for (const file of files.filter((name) =>
    /\.(css|scss|sass|less)$/.test(name),
  )) {
    const css = (await readFile(new URL(file, styles), "utf8")).replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    assert.doesNotMatch(
      css,
      /--sl-color-[\w-]+\s*:/i,
      `${file} declares a Starlight color`,
    );
    assert.doesNotMatch(
      css,
      /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b/i,
      `${file} contains a raw hex palette`,
    );
  }
});
