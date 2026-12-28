import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  link,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  rmdir,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const docsRoot = fileURLToPath(
  new URL("../src/content/docs/", import.meta.url),
);
const output = join(root, "public");
const docsIndex = fileURLToPath(
  new URL("../public/docs-index.json", import.meta.url),
);
const llmsSummary = fileURLToPath(
  new URL("../public/llms.txt", import.meta.url),
);
const llmsFull = fileURLToPath(
  new URL("../public/llms-full.txt", import.meta.url),
);
const sitemap = fileURLToPath(
  new URL("../public/sitemap.xml", import.meta.url),
);
const generatedOutputFiles = [
  "docs-index.json",
  "llms.txt",
  "llms-full.txt",
  "sitemap.xml",
];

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
    env: { ...process.env, SOURCE_DATE_EPOCH: "0" },
  });

  const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
  const [summary, full] = await Promise.all([
    readFile(llmsSummary, "utf8"),
    readFile(llmsFull, "utf8"),
  ]);
  const expectedDocumentCount = await countDocumentationFiles(docsRoot);

  assert.equal(bundle.schemaVersion, 1);
  assert.equal(bundle.source, "https://docs.fideslayer.com/");
  assert.equal(bundle.generatedAt, "1970-01-01T00:00:00.000Z");
  assert.equal(bundle.documents.length, expectedDocumentCount);
  assert.deepEqual(
    [...(await readFile(sitemap, "utf8")).matchAll(/<loc>([^<]*)<\/loc>/g)].map(
      ([, url]) => url,
    ),
    bundle.documents.map((document) => document.url),
    "sitemap.xml must list every docs-index URL in order",
  );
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
  assert.deepEqual(
    (await readdir(output)).filter((entry) =>
      entry.startsWith(".fideslayer-docs-index-"),
    ),
    [],
    "generation must remove its same-directory atomic-write staging areas",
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
    assert.doesNotMatch(document.markdown, /^---/m);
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

test("rejects a missing documentation source root with a clear error", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-missing-source-root-"),
  );
  const sourceBackup = join(temporaryRoot, "docs");
  const documentationSourceRoot = join(root, "src", "content", "docs");

  await rename(documentationSourceRoot, sourceBackup);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      (error) => {
        assert.equal(error.name, "Error");
        assert.match(
          error.stderr,
          /\nError: Documentation source root must be a real directory\.\n/,
        );
        return true;
      },
    );
  } finally {
    await rename(sourceBackup, documentationSourceRoot);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects an empty documentation source root", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-empty-source-root-"),
  );
  const sourceBackup = join(temporaryRoot, "docs");
  const documentationSourceRoot = join(root, "src", "content", "docs");

  await rename(documentationSourceRoot, sourceBackup);
  await mkdir(documentationSourceRoot);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source root must contain at least one Markdown page/,
    );
  } finally {
    await rm(documentationSourceRoot, { force: true, recursive: true });
    await rename(sourceBackup, documentationSourceRoot);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a regular file at the documentation source root", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-file-source-root-"),
  );
  const sourceBackup = join(temporaryRoot, "docs");
  const documentationSourceRoot = join(root, "src", "content", "docs");

  await rename(documentationSourceRoot, sourceBackup);
  await writeFile(documentationSourceRoot, "not a directory");

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source root must be a real directory/,
    );
  } finally {
    await rm(documentationSourceRoot, { force: true });
    await rename(sourceBackup, documentationSourceRoot);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a symlinked documentation source root", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-source-root-"),
  );
  const sourceBackup = join(temporaryRoot, "docs");
  const documentationSourceRoot = join(root, "src", "content", "docs");

  await rename(documentationSourceRoot, sourceBackup);
  await symlink(sourceBackup, documentationSourceRoot);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source root must be a real directory/,
    );
  } finally {
    await rm(documentationSourceRoot, { force: true, recursive: true });
    await rename(sourceBackup, documentationSourceRoot);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("creates a missing generated documentation output directory", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-missing-output-"),
  );
  const outputBackup = join(temporaryRoot, "public");

  await rename(output, outputBackup);

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
      env: { ...process.env, SOURCE_DATE_EPOCH: "0" },
    });

    assert.deepEqual(
      await readdir(output),
      generatedOutputFiles.toSorted(),
      "a missing output directory must be recreated with every generated artifact",
    );
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
    assert.equal(bundle.generatedAt, "1970-01-01T00:00:00.000Z");
  } finally {
    await rm(output, { force: true, recursive: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a symlinked generated documentation output directory", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-output-"),
  );
  const outputBackup = join(temporaryRoot, "public");
  const redirectedOutput = join(temporaryRoot, "redirected");

  await mkdir(output, { recursive: true });
  await rename(output, outputBackup);
  await mkdir(redirectedOutput);
  await symlink(redirectedOutput, output);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Generated documentation output must be a real directory/,
    );
    assert.deepEqual(await readdir(redirectedOutput), []);
  } finally {
    await rm(output, { force: true, recursive: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a symlinked generated documentation output file", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-output-file-symlink-"),
  );
  const outputBackup = join(temporaryRoot, "public");
  const redirectedOutput = join(temporaryRoot, "redirected-docs-index.json");

  await mkdir(output, { recursive: true });
  await rename(output, outputBackup);
  await mkdir(output);
  await writeFile(redirectedOutput, "outside generated output\n");
  await symlink(redirectedOutput, docsIndex);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Generated documentation output must be an unlinked regular file: docs-index\.json/,
    );
    assert.equal(
      await readFile(redirectedOutput, "utf8"),
      "outside generated output\n",
    );
  } finally {
    await rm(output, { force: true, recursive: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects hard-linked generated documentation output files", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-output-file-hardlink-"),
  );
  const outputBackup = join(temporaryRoot, "public");

  await mkdir(output, { recursive: true });
  await rename(output, outputBackup);

  try {
    for (const fileName of generatedOutputFiles) {
      const peer = join(temporaryRoot, `peer-${fileName}`);

      await mkdir(output);
      await writeFile(peer, "outside generated output\n");
      await link(peer, join(output, fileName));

      await assert.rejects(
        execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
          cwd: root,
        }),
        new RegExp(
          `Generated documentation output must be an unlinked regular file: ${fileName.replace(".", "\\.")}`,
        ),
      );
      assert.equal(await readFile(peer, "utf8"), "outside generated output\n");
      await rm(output, { force: true, recursive: true });
    }
  } finally {
    await rm(output, { force: true, recursive: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects directories that collide with generated documentation output files", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-output-file-directory-"),
  );
  const outputBackup = join(temporaryRoot, "public");

  await mkdir(output, { recursive: true });
  await rename(output, outputBackup);

  try {
    for (const fileName of generatedOutputFiles) {
      await mkdir(output);
      await mkdir(join(output, fileName));

      await assert.rejects(
        execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
          cwd: root,
        }),
        new RegExp(
          `Generated documentation output must be an unlinked regular file: ${fileName.replace(".", "\\.")}`,
        ),
      );
      await rm(output, { force: true, recursive: true });
    }
  } finally {
    await rm(output, { force: true, recursive: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preflights every generated output before rewriting any artifact", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-output-preflight-"),
  );
  const outputBackup = join(temporaryRoot, "public");
  const originalIndex = '{"preserved":true}\n';

  await mkdir(output, { recursive: true });
  await rename(output, outputBackup);
  await mkdir(output);
  await writeFile(docsIndex, originalIndex);
  await mkdir(join(output, "llms-full.txt"));

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Generated documentation output must be an unlinked regular file: llms-full\.txt/,
    );
    assert.equal(
      await readFile(docsIndex, "utf8"),
      originalIndex,
      "a later invalid output target must not partially rewrite docs-index.json",
    );
  } finally {
    await rm(output, { force: true, recursive: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a regular file at the generated documentation output path", async () => {
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "fideslayer-docs-output-file-"),
  );
  const outputBackup = join(temporaryRoot, "public");

  await mkdir(output, { recursive: true });
  await rename(output, outputBackup);
  await writeFile(output, "not a directory\n");

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Generated documentation output must be a real directory/,
    );
  } finally {
    await rm(output, { force: true });
    await rename(outputBackup, output);
    await rm(temporaryRoot, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("uses SOURCE_DATE_EPOCH for reproducible documentation bundles", async () => {
  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
      env: { ...process.env, SOURCE_DATE_EPOCH: "0" },
    });

    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
    assert.equal(bundle.generatedAt, "1970-01-01T00:00:00.000Z");
  } finally {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("supports pre-epoch SOURCE_DATE_EPOCH timestamps", async () => {
  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
      env: { ...process.env, SOURCE_DATE_EPOCH: "-1" },
    });

    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
    assert.equal(bundle.generatedAt, "1969-12-31T23:59:59.000Z");
  } finally {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("supports the earliest valid SOURCE_DATE_EPOCH timestamp", async () => {
  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
      env: { ...process.env, SOURCE_DATE_EPOCH: "-8640000000000" },
    });

    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
    assert.equal(bundle.generatedAt, "-271821-04-20T00:00:00.000Z");
  } finally {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("supports the latest valid SOURCE_DATE_EPOCH timestamp", async () => {
  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
      env: { ...process.env, SOURCE_DATE_EPOCH: "8640000000000" },
    });

    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));
    assert.equal(bundle.generatedAt, "+275760-09-13T00:00:00.000Z");
  } finally {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects invalid SOURCE_DATE_EPOCH values with a clear error", async () => {
  for (const sourceDateEpoch of [
    "",
    "not-a-timestamp",
    "1.5",
    "0x10",
    "8640000000001",
    "-8640000000001",
  ]) {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
        env: { ...process.env, SOURCE_DATE_EPOCH: sourceDateEpoch },
      }),
      /SOURCE_DATE_EPOCH must be a valid Unix timestamp in seconds/,
    );
  }
});

test("rejects an invalid SOURCE_DATE_EPOCH without rewriting generated artifacts", async () => {
  const generatedArtifacts = await Promise.all(
    [docsIndex, llmsSummary, llmsFull].map((file) => readFile(file, "utf8")),
  );

  await assert.rejects(
    execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
      env: { ...process.env, SOURCE_DATE_EPOCH: "not-a-timestamp" },
    }),
    /SOURCE_DATE_EPOCH must be a valid Unix timestamp in seconds/,
  );

  assert.deepEqual(
    await Promise.all(
      [docsIndex, llmsSummary, llmsFull].map((file) => readFile(file, "utf8")),
    ),
    generatedArtifacts,
    "invalid timestamps must not partially rewrite generated documentation artifacts",
  );
});

test("rejects unterminated frontmatter instead of exporting it as Markdown", async () => {
  const fixture = join(docsRoot, "unterminated-frontmatter-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Unterminated frontmatter fixture",
      "description: Verifies the frontmatter delimiter is required.",
      "",
      "Fixture body.",
      "",
    ].join("\n"),
  );

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation frontmatter must end with a closing delimiter/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("recognizes a closing frontmatter delimiter at end of file", async () => {
  const fixture = join(docsRoot, "frontmatter-eof-delimiter-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: End-of-file frontmatter fixture",
      "description: Verifies a closing delimiter does not require a trailing newline.",
      "---",
    ].join("\n"),
  );

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must contain exportable Markdown: frontmatter-eof-delimiter-fixture\.mdx/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects Markdown pages with no exportable content", async () => {
  const fixture = join(docsRoot, "empty-markdown-body-fixture.md");
  await writeFile(
    fixture,
    "---\ntitle: Empty Markdown body fixture\ndescription: Verifies empty body rejection.\n---\n\n \t\n",
  );

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must contain exportable Markdown: empty-markdown-body-fixture\.md/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a directory named like a Markdown page", async () => {
  const fixture = join(docsRoot, "directory-named-markdown-page.mdx");
  await mkdir(fixture);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must be a regular file: directory-named-markdown-page\.mdx/,
    );
  } finally {
    await rm(fixture, { force: true, recursive: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects Markdown pages whose only body content is an HTML comment", async () => {
  const fixture = join(docsRoot, "comment-only-markdown-body-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Comment-only Markdown body fixture",
      "description: Verifies comment-only body rejection.",
      "---",
      "",
      "<!-- This must not become exported documentation. -->",
      "",
    ].join("\n"),
  );

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must contain exportable Markdown: comment-only-markdown-body-fixture\.mdx/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("includes Markdown pages in the generated documentation bundle", async () => {
  const fixture = join(docsRoot, "markdown-index-fixture.md");
  await writeFile(
    fixture,
    "---\ntitle: Markdown index fixture\ndescription: Verifies Markdown export coverage.\naudience: integrator\n---\n\nFixture body.\n",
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
        audience: "integrator",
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

test("rejects Markdown pages with uppercase file extensions", async () => {
  const fixture = join(docsRoot, "uppercase-extension-fixture.MDX");
  await writeFile(fixture, "Uppercase extension fixture.\n");

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source uses an unsupported Markdown extension: uppercase-extension-fixture\.MDX/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("parses frontmatter delimiters with trailing whitespace", async () => {
  const fixture = join(docsRoot, "frontmatter-trailing-whitespace-fixture.mdx");
  await writeFile(
    fixture,
    "--- \t\ntitle: Frontmatter trailing whitespace fixture\ndescription: Verifies delimiter whitespace is not exported as page content.\n--- \t\n\nFixture body.\n",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(
        ({ slug }) => slug === "frontmatter-trailing-whitespace-fixture",
      ),
      {
        slug: "frontmatter-trailing-whitespace-fixture",
        locale: "en",
        canonicalSlug: "frontmatter-trailing-whitespace-fixture",
        title: "Frontmatter trailing whitespace fixture",
        description:
          "Verifies delimiter whitespace is not exported as page content.",
        audience: null,
        url: "https://docs.fideslayer.com/frontmatter-trailing-whitespace-fixture/",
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

test("preserves prose beginning with import or export while omitting MDX modules", async () => {
  const fixture = join(docsRoot, "import-export-prose-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Import and export prose fixture",
      "description: Verifies prose is not treated as an MDX module.",
      "---",
      "",
      'import { Card } from "@astrojs/starlight/components";',
      'export const pageType = "fixture";',
      'export type { PublicDocument } from "./types";',
      "",
      "import reports into your workspace.",
      "export reports after review.",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "import-export-prose-fixture",
      )?.markdown,
      "import reports into your workspace.\nexport reports after review.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves Card titles and content in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "card-export-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Card export fixture",
      "description: Verifies Card export coverage.",
      "---",
      "",
      "<CardGrid>",
      '  <Card title="First card" icon="puzzle">',
      "    First card body.",
      "  </Card>",
      '  <Card icon="rocket" title="Second card">',
      "    Second card body continues on the next line.",
      "    It must not keep Card indentation.",
      "  </Card>",
      "</CardGrid>",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(({ slug }) => slug === "card-export-fixture")
        ?.markdown,
      "## First card\n\nFirst card body.\n\n## Second card\n\nSecond card body continues on the next line.\nIt must not keep Card indentation.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves Card titles containing angle brackets in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "card-title-angle-bracket-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Card title angle bracket fixture",
      "description: Verifies Card titles preserve angle brackets.",
      "---",
      "",
      '<Card title="Review > approve" icon="check">',
      "  Card body.",
      "</Card>",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "card-title-angle-bracket-fixture",
      )?.markdown,
      "## Review > approve\n\nCard body.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves Card titles written as static JSX expressions in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "card-static-expression-title-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Static expression Card title fixture",
      "description: Verifies Card titles preserve static JSX expressions.",
      "---",
      "",
      '<Card title={"Review status"} icon="check">',
      "  Card body.",
      "</Card>",
      "",
      '<Card title="Team\'s review status" icon="check">',
      "  Apostrophe title card body.",
      "</Card>",
      "",
      "<Card title={'Second review status'} icon=\"check\">",
      "  Second card body.",
      "</Card>",
      "",
      '<Card title={`Template literal title`} icon="check">',
      "  Template literal card body.",
      "</Card>",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "card-static-expression-title-fixture",
      )?.markdown,
      "## Review status\n\nCard body.\n\n## Team's review status\n\nApostrophe title card body.\n\n## Second review status\n\nSecond card body.\n\n## Template literal title\n\nTemplate literal card body.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("omits dynamic Card titles from generated Markdown exports", async () => {
  const fixture = join(docsRoot, "card-dynamic-template-title-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Dynamic Card title fixture",
      "description: Verifies dynamic Card titles are not exported.",
      "---",
      "",
      '<Card title={`Run ${runId}`} icon="check">',
      "  Card body.",
      "</Card>",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "card-dynamic-template-title-fixture",
      )?.markdown,
      "Card body.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("omits HTML comment content from generated Markdown exports", async () => {
  const fixture = join(docsRoot, "html-comment-export-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: HTML comment export fixture",
      "description: Verifies HTML comments are not exported.",
      "---",
      "",
      "Visible introduction.",
      "<!-- Internal note: preserve a > b comparison. -->",
      "Visible conclusion.",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "html-comment-export-fixture",
      )?.markdown,
      "Visible introduction.\n\nVisible conclusion.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("omits raw HTML element content from generated Markdown exports", async () => {
  const fixture = join(docsRoot, "raw-html-export-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Raw HTML export fixture",
      "description: Verifies raw HTML content is not exported.",
      "---",
      "",
      "Visible introduction.",
      '<script>const privateToken = "do-not-export";</script>',
      "<style>.internal-only { display: none; }</style>",
      "Visible conclusion.",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(({ slug }) => slug === "raw-html-export-fixture")
        ?.markdown,
      "Visible introduction.\n\nVisible conclusion.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("omits unterminated raw HTML element content from generated Markdown exports", async () => {
  const fixture = join(
    docsRoot,
    "unterminated-raw-html-element-export-fixture.mdx",
  );
  await writeFile(
    fixture,
    [
      "---",
      "title: Unterminated raw HTML element export fixture",
      "description: Verifies unterminated raw HTML does not leak into exports.",
      "---",
      "",
      "Visible introduction.",
      '<div class="internal-only">Internal HTML-only note.',
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "unterminated-raw-html-element-export-fixture",
      )?.markdown,
      "Visible introduction.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("omits non-component raw HTML element content from generated Markdown exports", async () => {
  const fixture = join(docsRoot, "raw-html-element-export-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Raw HTML element export fixture",
      "description: Verifies raw HTML elements do not leak content into exports.",
      "---",
      "",
      "Visible introduction.",
      '<div class="internal-only">Internal HTML-only note.</div>',
      "Visible conclusion.",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "raw-html-element-export-fixture",
      )?.markdown,
      "Visible introduction.\n\nVisible conclusion.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves angle brackets inside fenced code blocks in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "code-fence-angle-brackets-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Code fence export fixture",
      "description: Verifies fenced code remains intact.",
      "---",
      "",
      "```tsx",
      "const node = <Widget value={1} />;",
      "```",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "code-fence-angle-brackets-fixture",
      )?.markdown,
      "```tsx\nconst node = <Widget value={1} />;\n```",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves unterminated fenced code blocks in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "unterminated-code-fence-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Unterminated code fence export fixture",
      "description: Verifies an unterminated fenced code block remains intact.",
      "---",
      "",
      "```tsx",
      "const node = <Widget value={1} />;",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "unterminated-code-fence-fixture",
      )?.markdown,
      "```tsx\nconst node = <Widget value={1} />;",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves angle brackets in inline code in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "inline-code-angle-brackets-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Inline code export fixture",
      "description: Verifies inline code remains intact.",
      "---",
      "",
      "Pass `<Widget value={1} />` to render the example.",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "inline-code-angle-brackets-fixture",
      )?.markdown,
      "Pass `<Widget value={1} />` to render the example.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves NUL placeholder-shaped text in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "nul-placeholder-fixture.mdx");
  const markdown = "Keep \u00000\u0000 exactly as written.";
  await writeFile(
    fixture,
    [
      "---",
      "title: NUL placeholder export fixture",
      "description: Verifies NUL text is not mistaken for an internal placeholder.",
      "---",
      "",
      markdown,
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(({ slug }) => slug === "nul-placeholder-fixture")
        ?.markdown,
      markdown,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves an unterminated inline code span in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "unterminated-inline-code-fixture.mdx");
  const markdown = "Show `<Widget value={1} /> exactly.";
  await writeFile(
    fixture,
    [
      "---",
      "title: Unterminated inline code export fixture",
      "description: Verifies unclosed inline code remains intact.",
      "---",
      "",
      markdown,
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "unterminated-inline-code-fixture",
      )?.markdown,
      markdown,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves escaped backticks without consuming later inline code in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "escaped-inline-backticks-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Escaped inline backticks export fixture",
      "description: Verifies escaped backticks do not consume inline code.",
      "---",
      "",
      "Use \\`<literal /> and real `<Widget value={1} />` markup.",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "escaped-inline-backticks-fixture",
      )?.markdown,
      "Use \\` and real `<Widget value={1} />` markup.",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves inline code when its delimiters follow even backslash runs", async () => {
  const fixture = join(docsRoot, "even-backslash-inline-code-fixture.mdx");
  const evenBackslashes = "\\".repeat(2);
  const inlineCode = `${evenBackslashes}\`<Widget value={1} />${evenBackslashes}\``;
  await writeFile(
    fixture,
    [
      "---",
      "title: Even backslash inline code export fixture",
      "description: Verifies even backslashes do not hide inline code.",
      "---",
      "",
      `Use ${inlineCode} exactly.`,
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "even-backslash-inline-code-fixture",
      )?.markdown,
      `Use ${inlineCode} exactly.`,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves angle brackets when a fenced code block uses a longer closing fence", async () => {
  const fixture = join(docsRoot, "extended-closing-code-fence-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Extended closing code fence export fixture",
      "description: Verifies extended closing fences remain intact.",
      "---",
      "",
      "```tsx",
      "const node = <Widget value={1} />;",
      "````",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "extended-closing-code-fence-fixture",
      )?.markdown,
      "```tsx\nconst node = <Widget value={1} />;\n````",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves angle brackets when a tilde-fenced code block uses a longer closing fence", async () => {
  const fixture = join(docsRoot, "extended-tilde-code-fence-fixture.mdx");
  await writeFile(
    fixture,
    [
      "---",
      "title: Extended tilde code fence export fixture",
      "description: Verifies tilde-fenced code remains intact.",
      "---",
      "",
      "~~~~tsx",
      "const node = <Widget value={1} />;",
      "~~~~~",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "extended-tilde-code-fence-fixture",
      )?.markdown,
      "~~~~tsx\nconst node = <Widget value={1} />;\n~~~~~",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("preserves angle brackets inside indented fenced code blocks in generated Markdown exports", async () => {
  const fixture = join(
    docsRoot,
    "indented-code-fence-angle-brackets-fixture.mdx",
  );
  await writeFile(
    fixture,
    [
      "---",
      "title: Indented code fence export fixture",
      "description: Verifies indented fenced code remains intact.",
      "---",
      "",
      "  ```tsx",
      "  const node = <Widget value={1} />;",
      "  ```",
      "",
    ].join("\n"),
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.equal(
      bundle.documents.find(
        ({ slug }) => slug === "indented-code-fence-angle-brackets-fixture",
      )?.markdown,
      "```tsx\n  const node = <Widget value={1} />;\n  ```",
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects Markdown files that resolve to the same documentation slug", async () => {
  const markdownFixture = join(docsRoot, "duplicate-slug-fixture.md");
  const mdxFixture = join(docsRoot, "duplicate-slug-fixture.mdx");
  await Promise.all([
    writeFile(markdownFixture, "Markdown fixture body.\n"),
    writeFile(mdxFixture, "MDX fixture body.\n"),
  ]);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /duplicate-slug-fixture\.md and duplicate-slug-fixture\.mdx resolve to the same slug: duplicate-slug-fixture/,
    );
  } finally {
    await Promise.all([
      rm(markdownFixture, { force: true }),
      rm(mdxFixture, { force: true }),
    ]);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects a page and nested index that resolve to the same documentation slug", async () => {
  const page = join(docsRoot, "nested-index-slug-fixture.mdx");
  const indexDirectory = join(docsRoot, "nested-index-slug-fixture");
  const index = join(indexDirectory, "index.mdx");
  await Promise.all([
    writeFile(page, "Page fixture body.\n"),
    mkdir(indexDirectory),
  ]);
  await writeFile(index, "Index fixture body.\n");

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /nested-index-slug-fixture\.mdx and nested-index-slug-fixture\/index\.mdx resolve to the same slug: nested-index-slug-fixture/,
    );
  } finally {
    await Promise.all([
      rm(page, { force: true }),
      rm(indexDirectory, { force: true, recursive: true }),
    ]);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects Markdown paths that would generate non-URL-safe slugs", async () => {
  const fixture = join(docsRoot, "invalid_slug_fixture.mdx");
  await writeFile(fixture, "Fixture body.\n");

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation path must resolve to a URL-safe slug: invalid_slug_fixture\.mdx/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("parses UTF-8 BOM frontmatter in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "utf8-bom-frontmatter-fixture.md");
  await writeFile(
    fixture,
    "\uFEFF---\ntitle: UTF-8 BOM frontmatter fixture\ndescription: Verifies UTF-8 BOM frontmatter parsing.\n---\n\nFixture body.\n",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(
        ({ slug }) => slug === "utf8-bom-frontmatter-fixture",
      ),
      {
        slug: "utf8-bom-frontmatter-fixture",
        locale: "en",
        canonicalSlug: "utf8-bom-frontmatter-fixture",
        title: "UTF-8 BOM frontmatter fixture",
        description: "Verifies UTF-8 BOM frontmatter parsing.",
        audience: null,
        url: "https://docs.fideslayer.com/utf8-bom-frontmatter-fixture/",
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

test("parses CRLF frontmatter in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "crlf-frontmatter-fixture.md");
  await writeFile(
    fixture,
    "---\r\ntitle: CRLF frontmatter fixture\r\ndescription: Verifies Windows-style frontmatter parsing.\r\n---\r\n\r\nFixture body.\r\n",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(({ slug }) => slug === "crlf-frontmatter-fixture"),
      {
        slug: "crlf-frontmatter-fixture",
        locale: "en",
        canonicalSlug: "crlf-frontmatter-fixture",
        title: "CRLF frontmatter fixture",
        description: "Verifies Windows-style frontmatter parsing.",
        audience: null,
        url: "https://docs.fideslayer.com/crlf-frontmatter-fixture/",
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

test("parses classic Mac frontmatter in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "classic-mac-frontmatter-fixture.md");
  await writeFile(
    fixture,
    "---\rtitle: Classic Mac frontmatter fixture\rdescription: Verifies classic Mac frontmatter parsing.\r---\r\rFixture body.\r",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(
        ({ slug }) => slug === "classic-mac-frontmatter-fixture",
      ),
      {
        slug: "classic-mac-frontmatter-fixture",
        locale: "en",
        canonicalSlug: "classic-mac-frontmatter-fixture",
        title: "Classic Mac frontmatter fixture",
        description: "Verifies classic Mac frontmatter parsing.",
        audience: null,
        url: "https://docs.fideslayer.com/classic-mac-frontmatter-fixture/",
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

test("normalizes classic Mac line endings without frontmatter", async () => {
  const fixture = join(docsRoot, "classic-mac-body-fixture.md");
  await writeFile(fixture, "Classic Mac body.\r\rSecond paragraph.\r");

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(({ slug }) => slug === "classic-mac-body-fixture"),
      {
        slug: "classic-mac-body-fixture",
        locale: "en",
        canonicalSlug: "classic-mac-body-fixture",
        title: "classic-mac-body-fixture",
        description: "",
        audience: null,
        url: "https://docs.fideslayer.com/classic-mac-body-fixture/",
        markdown: "Classic Mac body.\n\nSecond paragraph.",
      },
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("normalizes a UTF-8 BOM without frontmatter in generated Markdown exports", async () => {
  const fixture = join(docsRoot, "utf8-bom-body-fixture.md");
  await writeFile(fixture, "\uFEFFBOM body.\n\nSecond paragraph.\n");

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(({ slug }) => slug === "utf8-bom-body-fixture"),
      {
        slug: "utf8-bom-body-fixture",
        locale: "en",
        canonicalSlug: "utf8-bom-body-fixture",
        title: "utf8-bom-body-fixture",
        description: "",
        audience: null,
        url: "https://docs.fideslayer.com/utf8-bom-body-fixture/",
        markdown: "BOM body.\n\nSecond paragraph.",
      },
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("assigns a localized root index its canonical documentation slug", async () => {
  const localeDirectory = join(docsRoot, "he");
  const localeDirectoryWasPresent = await readdir(localeDirectory).then(
    () => true,
    (error) => {
      if (error.code === "ENOENT") return false;
      throw error;
    },
  );
  await mkdir(localeDirectory, { recursive: true });
  const fixture = join(localeDirectory, "index.mdx");
  const fixtureWasPresent = await readFile(fixture, "utf8").then(
    () => true,
    (error) => {
      if (error.code === "ENOENT") return false;
      throw error;
    },
  );
  if (fixtureWasPresent) throw new Error(`Fixture already exists: ${fixture}`);
  await writeFile(
    fixture,
    "---\ntitle: Hebrew root index fixture\ndescription: Verifies localized root index metadata.\n---\n\nFixture body.\n",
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
        title: "Hebrew root index fixture",
        description: "Verifies localized root index metadata.",
        audience: null,
        url: "https://docs.fideslayer.com/he/",
        markdown: "Fixture body.",
      },
    );
  } finally {
    await rm(fixture, { force: true });
    if (!localeDirectoryWasPresent) await rmdir(localeDirectory);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("assigns localized nested indexes their canonical documentation slug", async () => {
  const localeDirectory = join(docsRoot, "he");
  const localeDirectoryWasPresent = await readdir(localeDirectory).then(
    () => true,
    (error) => {
      if (error.code === "ENOENT") return false;
      throw error;
    },
  );
  await mkdir(localeDirectory, { recursive: true });
  const fixtureSlug = "localized-index-fixture";
  const fixtureDirectory = join(localeDirectory, fixtureSlug);
  await mkdir(fixtureDirectory);
  const fixture = join(fixtureDirectory, "index.mdx");
  await writeFile(
    fixture,
    "---\ntitle: Hebrew nested index fixture\ndescription: Verifies localized nested index metadata.\n---\n\nFixture body.\n",
  );

  try {
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
    const bundle = JSON.parse(await readFile(docsIndex, "utf8"));

    assert.deepEqual(
      bundle.documents.find(({ slug }) => slug === `he/${fixtureSlug}`),
      {
        slug: `he/${fixtureSlug}`,
        locale: "he",
        canonicalSlug: fixtureSlug,
        title: "Hebrew nested index fixture",
        description: "Verifies localized nested index metadata.",
        audience: null,
        url: `https://docs.fideslayer.com/he/${fixtureSlug}/`,
        markdown: "Fixture body.",
      },
    );
  } finally {
    await rm(fixtureDirectory, { force: true, recursive: true });
    if (!localeDirectoryWasPresent) await rmdir(localeDirectory);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects invalid UTF-8 documentation sources before generating exports", async () => {
  const fixture = join(docsRoot, "invalid-utf8-source-fixture.mdx");
  await writeFile(
    fixture,
    Buffer.from([
      0x2d, 0x2d, 0x2d, 0x0a, 0x74, 0x69, 0x74, 0x6c, 0x65, 0x3a, 0x20, 0xff,
      0x0a, 0x2d, 0x2d, 0x2d, 0x0a, 0x46, 0x69, 0x78, 0x74, 0x75, 0x72, 0x65,
      0x20, 0x62, 0x6f, 0x64, 0x79, 0x2e, 0x0a,
    ]),
  );

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must be valid UTF-8: invalid-utf8-source-fixture\.mdx/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects hard-linked Markdown sources before indexing duplicate content", async () => {
  const targetDirectory = join(root, "hardlinked-doc-source-target");
  const target = join(targetDirectory, "outside.mdx");
  const fixture = join(docsRoot, "hardlinked-doc-source-fixture.mdx");

  await mkdir(targetDirectory);
  await writeFile(target, "Outside documentation source.\n");
  await link(target, fixture);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must be an unlinked regular file: hardlinked-doc-source-fixture\.mdx/,
    );
  } finally {
    await Promise.all([
      rm(fixture, { force: true }),
      rm(targetDirectory, { force: true, recursive: true }),
    ]);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects symbolic links in documentation source directories", async () => {
  const targetDirectory = join(root, "symlinked-doc-source-target");
  const target = join(targetDirectory, "outside.mdx");
  const fixture = join(docsRoot, "symlinked-doc-source-fixture");
  await mkdir(targetDirectory);
  await writeFile(target, "Outside documentation source.\n");
  await symlink(targetDirectory, fixture);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must not contain symbolic links/,
    );
  } finally {
    await Promise.all([
      rm(fixture, { force: true, recursive: true }),
      rm(targetDirectory, { force: true, recursive: true }),
    ]);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects symbolic links that look like Markdown sources", async () => {
  const targetDirectory = join(root, "symlinked-markdown-source-target");
  const target = join(targetDirectory, "outside.mdx");
  const fixture = join(docsRoot, "symlinked-markdown-source-fixture.mdx");
  await mkdir(targetDirectory);
  await writeFile(target, "Outside documentation source.\n");
  await symlink(target, fixture);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must not contain symbolic links: symlinked-markdown-source-fixture\.mdx/,
    );
  } finally {
    await Promise.all([
      rm(fixture, { force: true }),
      rm(targetDirectory, { force: true, recursive: true }),
    ]);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects symbolic links regardless of their file extension", async () => {
  const targetDirectory = join(root, "symlinked-non-markdown-source-target");
  const target = join(targetDirectory, "outside.txt");
  const fixture = join(docsRoot, "symlinked-non-markdown-source-fixture.txt");
  await mkdir(targetDirectory);
  await writeFile(target, "Outside documentation source.\n");
  await symlink(target, fixture);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must not contain symbolic links: symlinked-non-markdown-source-fixture\.txt/,
    );
  } finally {
    await Promise.all([
      rm(fixture, { force: true }),
      rm(targetDirectory, { force: true, recursive: true }),
    ]);
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects non-regular Markdown sources before attempting to read them", async () => {
  const fixture = join(docsRoot, "special-doc-source-fixture.mdx");
  await execFileAsync("mkfifo", [fixture]);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must be a regular file: special-doc-source-fixture\.mdx/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});

test("rejects non-regular non-Markdown sources instead of silently skipping them", async () => {
  const fixture = join(docsRoot, "special-doc-source-fixture.txt");
  await execFileAsync("mkfifo", [fixture]);

  try {
    await assert.rejects(
      execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
        cwd: root,
      }),
      /Documentation source must be a regular file or directory: special-doc-source-fixture\.txt/,
    );
  } finally {
    await rm(fixture, { force: true });
    await execFileAsync(process.execPath, ["scripts/build-docs-index.mjs"], {
      cwd: root,
    });
  }
});
