import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { discoverDocumentationRoutes } from "./pages.mjs";

async function makeDocsDirectory() {
  const directory = await mkdtemp(join(tmpdir(), "fideslayer-doc-routes-"));
  await mkdir(join(directory, "guides"), { recursive: true });
  await mkdir(join(directory, "he"), { recursive: true });
  await Promise.all([
    writeFile(join(directory, "index.mdx"), "---\ntitle: Home\n---\n"),
    writeFile(
      join(directory, "quickstart.mdx"),
      "---\ntitle: Quickstart\n---\n",
    ),
    writeFile(
      join(directory, "guides", "install.md"),
      "---\ntitle: Install\n---\n",
    ),
    writeFile(
      join(directory, "he", "quickstart.mdx"),
      "---\ntitle: התחלה\n---\n",
    ),
    writeFile(join(directory, "notes.txt"), "not a documentation page"),
  ]);
  return directory;
}

test("discovers every eligible English documentation route", async (t) => {
  const docsDirectory = await makeDocsDirectory();
  t.after(() => rm(docsDirectory, { recursive: true, force: true }));

  assert.deepEqual(discoverDocumentationRoutes({ docsDirectory }), [
    { route: "/", baseline: "index" },
    { route: "/guides/install/", baseline: "guides/install" },
    { route: "/quickstart/", baseline: "quickstart" },
  ]);
});

test("excludes localized and non-documentation paths", async (t) => {
  const docsDirectory = await makeDocsDirectory();
  t.after(() => rm(docsDirectory, { recursive: true, force: true }));

  const routes = discoverDocumentationRoutes({ docsDirectory }).map(
    ({ route }) => route,
  );
  assert(!routes.includes("/he/quickstart/"));
  assert(!routes.includes("/notes/"));
});

test("keeps route-to-baseline mapping stable for nested index pages", async (t) => {
  const docsDirectory = await makeDocsDirectory();
  await mkdir(join(docsDirectory, "guides", "getting-started"));
  await writeFile(
    join(docsDirectory, "guides", "getting-started", "index.mdx"),
    "---\ntitle: Getting started\n---\n",
  );
  t.after(() => rm(docsDirectory, { recursive: true, force: true }));

  assert.deepEqual(discoverDocumentationRoutes({ docsDirectory }).at(1), {
    route: "/guides/getting-started/",
    baseline: "guides/getting-started/index",
  });
});
