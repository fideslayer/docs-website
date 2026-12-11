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
