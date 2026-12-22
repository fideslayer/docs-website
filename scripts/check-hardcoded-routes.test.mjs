import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  HardcodedRouteError,
  checkHardcodedRoutes,
  findHardcodedRouteViolations,
} from "./check-hardcoded-routes.mjs";

const routes = ["/", "/concepts/", "/getting-started/quickstart/"];

test("rejects a hardcoded route that does not exist in the source pages", () => {
  const violations = findHardcodedRouteViolations(
    'await page.goto("/concepts/legacy/", { waitUntil: "networkidle" });',
    "tests/example/screenshots.spec.mjs",
    routes,
  );
  assert.equal(violations.length, 1);
  assert.match(violations[0], /tests\/example\/screenshots\.spec\.mjs:1/);
  assert.match(violations[0], /\/concepts\/legacy\//);
});

test("accepts routes present in the source pages in either trailing-slash form", () => {
  assert.deepEqual(
    findHardcodedRouteViolations(
      ['await page.goto("/", {});', 'await page.goto("/concepts", {});'].join(
        "\n",
      ),
      "tests/example/screenshots.spec.mjs",
      routes,
    ),
    [],
  );
});

test("ignores anchors, external URLs, and interpolated templates", () => {
  assert.deepEqual(
    findHardcodedRouteViolations(
      [
        "await page.waitForURL('/concepts/#section');",
        'await page.goto("https://example.com/concepts/missing/");',
        "await page.goto(`/concepts/${slug}/`);",
        'await page.goto("//other.example/x/");',
      ].join("\n"),
      "tests/example/screenshots.spec.mjs",
      routes,
    ),
    [],
  );
});

test("the repository's own spec files pass the check", () => {
  assert.doesNotThrow(() => checkHardcodedRoutes());
});

test("fails on a fixture tree that hardcodes a retired route", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "fideslayer-route-check-"));
  await mkdir(join(directory, "nested"), { recursive: true });
  await writeFile(
    join(directory, "screenshots.spec.mjs"),
    'import { test } from "@playwright/test";\nawait page.goto("/getting-started/quickstart/", {});\ntest("x", async ({ page }) => { await page.goto("/concepts/"); });\n',
  );
  await writeFile(
    join(directory, "nested", "screenshots.spec.mjs"),
    'test("x", async ({ page }) => { await page.goto("/concepts/retired-page/"); });\n',
  );
  t.after(() => rm(directory, { recursive: true, force: true }));

  assert.throws(
    () => checkHardcodedRoutes({ testsDirectory: directory, routes }),
    (error) =>
      error instanceof HardcodedRouteError &&
      /documentation routes that no longer exist[\s\S]*nested\/screenshots\.spec\.mjs:1[\s\S]*\/concepts\/retired-page\//.test(
        error.message,
      ),
  );
});

test("passes on a clean fixture tree", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "fideslayer-route-check-"));
  await writeFile(
    join(directory, "screenshots.spec.mjs"),
    'test("x", async ({ page }) => { await page.goto("/getting-started/quickstart/"); });\n',
  );
  t.after(() => rm(directory, { recursive: true, force: true }));

  assert.doesNotThrow(() =>
    checkHardcodedRoutes({ testsDirectory: directory, routes }),
  );
});
