import assert from "node:assert/strict";
import test from "node:test";
import { findBaselineProblems } from "./check-screenshot-baselines.mjs";

const pageCount = 120;

function makePages(count) {
  return Array.from({ length: count }, (_, index) => ({
    route: `/page-${index}/`,
    baseline: `page-${index}`,
  }));
}

function pagePath(pageIndex, extension = ".mdx") {
  return `src/content/docs/page-${pageIndex}${extension}`;
}

function baselinePath(pageIndex, project) {
  return `src/content/docs/page-${pageIndex}/screenshots/${project}.png`;
}

function makeChanged(paths) {
  const changed = new Set(paths);
  return (path) => changed.has(path);
}

test("passes for every changed page with fresh committed baselines", () => {
  const pages = makePages(pageCount);
  const queries = [];
  const result = findBaselineProblems({
    pages,
    changed: makeChanged(
      pages.flatMap((_, index) => [
        pagePath(index),
        baselinePath(index, "desktop"),
        baselinePath(index, "mobile"),
      ]),
    ),
    lastChanged: (path) => {
      queries.push(path);
      return 1000;
    },
  });

  assert.deepEqual(result.problems, []);
  // One page query plus one baseline query per project, for every page.
  assert.equal(result.queries, pageCount * 3);
  assert.equal(queries.length, result.queries);
  assert.equal(new Set(queries).size, queries.length);
});

test("ignores pages the checked range did not change", () => {
  const pages = makePages(pageCount);
  const queries = [];
  const result = findBaselineProblems({
    pages,
    changed: makeChanged([
      pagePath(0),
      baselinePath(0, "desktop"),
      baselinePath(0, "mobile"),
    ]),
    lastChanged: (path) => {
      queries.push(path);
      return 1000;
    },
  });

  assert.deepEqual(result.problems, []);
  assert.deepEqual(queries, [
    pagePath(0),
    baselinePath(0, "desktop"),
    baselinePath(0, "mobile"),
  ]);
});

test("reports a changed page whose baseline image is missing", () => {
  const pages = makePages(pageCount);
  const result = findBaselineProblems({
    pages,
    changed: makeChanged([pagePath(7), baselinePath(7, "desktop")]),
    lastChanged: (path) => (path === baselinePath(7, "mobile") ? null : 1000),
  });

  assert.equal(result.problems.length, 1);
  assert.match(
    result.problems[0],
    /\/page-7\/ changed but has no committed mobile screenshot baseline/,
  );
  assert.match(result.problems[0], /page-7\/screenshots\/mobile\.png/);
});

test("reports a changed page whose committed baseline did not change", () => {
  const pages = makePages(pageCount);
  const result = findBaselineProblems({
    pages,
    changed: makeChanged([pagePath(3), baselinePath(3, "desktop")]),
    lastChanged: () => 1000,
  });

  assert.equal(result.problems.length, 1);
  assert.match(
    result.problems[0],
    /\/page-3\/ changed but its mobile screenshot baseline .* did not/,
  );
});

test("reports a changed page whose baseline is older than the page", () => {
  const pages = makePages(pageCount);
  const result = findBaselineProblems({
    pages,
    changed: makeChanged(
      pages.flatMap((_, index) => [
        pagePath(index),
        baselinePath(index, "desktop"),
        baselinePath(index, "mobile"),
      ]),
    ),
    lastChanged: (path) => (path === baselinePath(5, "desktop") ? 500 : 1000),
  });

  assert.equal(result.problems.length, 1);
  assert.match(
    result.problems[0],
    /\/page-5\/ has a stale desktop screenshot baseline/,
  );
  assert.match(result.problems[0], /page last changed at 1000/);
  assert.match(result.problems[0], /baseline last changed at 500/);
});

test("stops probing page extensions after the first hit", () => {
  const pages = makePages(1);
  const queries = [];
  const result = findBaselineProblems({
    pages,
    changed: makeChanged([
      pagePath(0, ".md"),
      baselinePath(0, "desktop"),
      baselinePath(0, "mobile"),
    ]),
    lastChanged: (path) => {
      queries.push(path);
      return 1000;
    },
  });

  assert.deepEqual(result.problems, []);
  assert.deepEqual(queries, [
    pagePath(0, ".md"),
    baselinePath(0, "desktop"),
    baselinePath(0, "mobile"),
  ]);
});
