import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  mkdir,
  readdir,
  readFile,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const docsRoot = fileURLToPath(
  new URL("../src/content/docs/", import.meta.url),
);
const docsIndex = fileURLToPath(
  new URL("../public/docs-index.json", import.meta.url),
);
const llmsSummary = fileURLToPath(
  new URL("../public/llms.txt", import.meta.url),
);
const llmsFull = fileURLToPath(
  new URL("../public/llms-full.txt", import.meta.url),
);

async function countDocumentationFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const counts = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory()
        ? countDocumentationFiles(path)
        : Number(
            [".md", ".mdx"].some((extension) => entry.name.endsWith(extension)),
          );
    }),
  );
  return counts.reduce((total, count) => total + count, 0);
}

test("generates one complete, unique docs-index entry for every Markdown page", async () => {
  await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
    cwd: root,
  });

  const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
  const [summary, full] = await Promise.all([
    readFile(llmsSummary, "utf8"),
    readFile(llmsFull, "utf8"),
  ]);
  const expectedDocumentCount = await countDocumentationFiles(docsRoot);

  assert.equal(bundle.schemaVersion, 1);
  assert.equal(bundle.source, "https://docs.fideslayer.com/");
  assert.match(
    bundle.generatedAt,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
  );
  assert.equal(Number.isNaN(Date.parse(bundle.generatedAt)), false);
  assert.equal(bundle.documents.length, expectedDocumentCount);
  assert.equal(
    new Set(bundle.documents.map((document) => document.slug)).size,
    expectedDocumentCount,
  );
  assert.equal(
    new Set(
      bundle.documents.map(
        (document) => `${document.locale}:${document.canonicalSlug}`,
      ),
    ).size,
    expectedDocumentCount,
    "each locale must have at most one document for a canonical slug",
  );
  assert.deepEqual(
    bundle.documents.map((document) => document.slug),
    bundle.documents.map((document) => document.slug).toSorted(),
    "docs-index entries must have a stable lexical order",
  );
  const documentMetadata = bundle.documents.map(
    ({ title, url, description }) => ({ title, url, description }),
  );
  assert.deepEqual(
    [
      ...summary.matchAll(
        /^- \[([^\]]+)\]\((https:\/\/docs\.fideslayer\.com\/[^)]*)\): (.+)$/gm,
      ),
    ].map(([, title, url, description]) => ({ title, url, description })),
    documentMetadata,
    "llms.txt entries must preserve docs-index metadata in order",
  );
  assert.deepEqual(
    [
      ...full.matchAll(
        /^## ([^\n]+)\n\nSource: (https:\/\/docs\.fideslayer\.com\/\S*)$/gm,
      ),
    ].map(([, title, url]) => ({ title, url })),
    bundle.documents.map(({ title, url }) => ({ title, url })),
    "llms-full.txt document headers must preserve docs-index metadata in order",
  );
  assert.equal(
    full,
    `# FidesLayer documentation\n\n${bundle.documents
      .map(
        (document) =>
          `## ${document.title}\n\nSource: ${document.url}\n\n${document.markdown}`,
      )
      .join("\n\n---\n\n")}\n`,
    "llms-full.txt must preserve each generated document body in order",
  );

  for (const document of bundle.documents) {
    assert.match(document.slug, /^(index|[a-z0-9-]+(?:\/[a-z0-9-]+)*)$/);
    assert.match(document.locale, /^[a-z]{2}$/);
    assert.match(
      document.canonicalSlug,
      /^(index|[a-z0-9-]+(?:\/[a-z0-9-]+)*)$/,
    );
    let expectedCanonicalSlug = document.slug;
    if (document.locale !== "en") {
      assert.ok(
        document.slug === document.locale ||
          document.slug.startsWith(`${document.locale}/`),
      );
      expectedCanonicalSlug =
        document.slug === document.locale
          ? "index"
          : document.slug.slice(document.locale.length + 1);
    }
    assert.equal(document.canonicalSlug, expectedCanonicalSlug);
    assert.equal(
      document.url,
      `https://docs.fideslayer.com/${document.slug === "index" ? "" : `${document.slug}/`}`,
    );
    assert.match(document.title, /\S/);
    assert.match(document.description, /\S/);
    assert.match(document.markdown, /\S/);
    assert.doesNotMatch(document.markdown, /^(?:---|import\s|export\s)/m);
    assert.match(
      summary,
      new RegExp(
        `\\(${document.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`,
      ),
    );
    assert.match(
      full,
      new RegExp(
        `Source: ${document.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
      ),
    );
  }
});

test("includes Markdown pages in the generated documentation bundle", async () => {
  const fixture = join(docsRoot, "markdown-index-fixture.md");
  await writeFile(
    fixture,
    "---\ntitle: Markdown index fixture\ndescription: Verifies Markdown export coverage.\n---\n\nFixture body.\n",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(({ slug }) => slug === "markdown-index-fixture"),
      {
        slug: "markdown-index-fixture",
        locale: "en",
        canonicalSlug: "markdown-index-fixture",
        title: "Markdown index fixture",
        description: "Verifies Markdown export coverage.",
        audience: null,
        url: "https://docs.fideslayer.com/markdown-index-fixture/",
        markdown: "Fixture body.",
      },
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("assigns configured locale directories their canonical documentation slug", async () => {
  const localeDirectory = join(docsRoot, "he");
  const fixture = join(localeDirectory, "index.mdx");
  const original = await readFile(fixture).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  const createdDirectory = await mkdir(localeDirectory, { recursive: true });
  await writeFile(
    fixture,
    "---\ntitle: Hebrew index fixture\ndescription: Verifies localized index metadata.\n---\n\nFixture body.\n",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(({ slug }) => slug === "he"),
      {
        slug: "he",
        locale: "he",
        canonicalSlug: "index",
        title: "Hebrew index fixture",
        description: "Verifies localized index metadata.",
        audience: null,
        url: "https://docs.fideslayer.com/he/",
        markdown: "Fixture body.",
      },
    );
  } finally {
    if (original) await writeFile(fixture, original);
    else await rm(fixture, { force: true });
    if (createdDirectory) await rmdir(localeDirectory);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});
