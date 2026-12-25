import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchLastChangedTimes,
  findBaselineObligations,
  findBaselineProblems,
} from "./check-screenshot-baselines.mjs";

const pageCount = 120;
// The outside work (git history probes) is a single batched call no matter
// how many pages the range changed, so the call count is fixed.
const fixedCallCount = 1;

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

/**
 * Build a fake git runner whose `git log --name-only --format=%ct` output is
 * derived from `commitTimes` (path -> unix seconds), newest commits first.
 * Records every invocation so tests can assert the outside-call count.
 */
function makeFakeGit(commitTimes) {
  const calls = [];
  const runGit = (args) => {
    calls.push(args);
    const paths = args.slice(args.indexOf("--") + 1);
    const entries = paths
      .filter((path) => commitTimes[path] !== undefined)
      .sort((left, right) => commitTimes[right] - commitTimes[left]);
    return entries.map((path) => `${commitTimes[path]}\n${path}`).join("\n");
  };
  return { calls, runGit };
}

function checkProblems({ pages, changed, commitTimes }) {
  const obligations = findBaselineObligations({ pages, changed });
  const probedPaths = obligations.flatMap((obligation) => [
    obligation.pagePath,
    ...obligation.baselinePaths,
  ]);
  const fake = makeFakeGit(commitTimes);
  const { times, queries } = fetchLastChangedTimes(probedPaths, {
    headRef: "HEAD",
    runGit: fake.runGit,
  });
  const problems = findBaselineProblems({ obligations, changed, times });
  return { problems, queries, calls: fake.calls };
}

test("passes for every changed page with fresh committed baselines", () => {
  const pages = makePages(pageCount);
  const changed = makeChanged(
    pages.flatMap((_, index) => [
      pagePath(index),
      baselinePath(index, "desktop"),
      baselinePath(index, "mobile"),
    ]),
  );
  const commitTimes = Object.fromEntries(
    pages.flatMap((_, index) => [
      [pagePath(index), 1000],
      [baselinePath(index, "desktop"), 1000],
      [baselinePath(index, "mobile"), 1000],
    ]),
  );
  const result = checkProblems({ pages, changed, commitTimes });

  assert.deepEqual(result.problems, []);
  // A fixed number of outside calls, strictly fewer than the page count.
  assert.equal(result.queries, fixedCallCount);
  assert.equal(result.calls.length, fixedCallCount);
  assert.ok(result.calls.length < pageCount);
});

test("outside-call count stays fixed as the page count grows", () => {
  for (const count of [pageCount, pageCount * 2]) {
    const pages = makePages(count);
    const changed = makeChanged(
      pages.flatMap((_, index) => [
        pagePath(index),
        baselinePath(index, "desktop"),
        baselinePath(index, "mobile"),
      ]),
    );
    const commitTimes = Object.fromEntries(
      pages.flatMap((_, index) => [
        [pagePath(index), 1000],
        [baselinePath(index, "desktop"), 1000],
        [baselinePath(index, "mobile"), 1000],
      ]),
    );
    const result = checkProblems({ pages, changed, commitTimes });

    assert.deepEqual(result.problems, []);
    assert.equal(result.queries, fixedCallCount);
    assert.equal(result.calls.length, fixedCallCount);
    assert.ok(result.calls.length < count);
  }
});

test("ignores pages the checked range did not change", () => {
  const pages = makePages(pageCount);
  const result = checkProblems({
    pages,
    changed: makeChanged([
      pagePath(0),
      baselinePath(0, "desktop"),
      baselinePath(0, "mobile"),
    ]),
    commitTimes: {
      [pagePath(0)]: 1000,
      [baselinePath(0, "desktop")]: 1000,
      [baselinePath(0, "mobile")]: 1000,
    },
  });

  assert.deepEqual(result.problems, []);
  assert.equal(result.calls.length, fixedCallCount);
  // Only the changed page's paths are probed, still in a single call.
  assert.deepEqual(result.calls[0].slice(result.calls[0].indexOf("--") + 1), [
    pagePath(0),
    baselinePath(0, "desktop"),
    baselinePath(0, "mobile"),
  ]);
});

test("reports a changed page whose baseline image is missing", () => {
  const pages = makePages(pageCount);
  const result = checkProblems({
    pages,
    changed: makeChanged([pagePath(7), baselinePath(7, "desktop")]),
    commitTimes: {
      [pagePath(7)]: 1000,
      [baselinePath(7, "desktop")]: 1000,
    },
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
  const result = checkProblems({
    pages,
    changed: makeChanged([pagePath(3), baselinePath(3, "desktop")]),
    commitTimes: {
      [pagePath(3)]: 1000,
      [baselinePath(3, "desktop")]: 1000,
      [baselinePath(3, "mobile")]: 1000,
    },
  });

  assert.equal(result.problems.length, 1);
  assert.match(
    result.problems[0],
    /\/page-3\/ changed but its mobile screenshot baseline .* did not/,
  );
});

test("reports a changed page whose baseline is older than the page", () => {
  const pages = makePages(pageCount);
  const result = checkProblems({
    pages,
    changed: makeChanged(
      pages.flatMap((_, index) => [
        pagePath(index),
        baselinePath(index, "desktop"),
        baselinePath(index, "mobile"),
      ]),
    ),
    commitTimes: Object.fromEntries(
      pages.flatMap((_, index) => [
        [pagePath(index), 1000],
        [baselinePath(index, "desktop"), index === 5 ? 500 : 1000],
        [baselinePath(index, "mobile"), 1000],
      ]),
    ),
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
  const result = checkProblems({
    pages,
    changed: makeChanged([
      pagePath(0, ".md"),
      baselinePath(0, "desktop"),
      baselinePath(0, "mobile"),
    ]),
    commitTimes: {
      [pagePath(0, ".md")]: 1000,
      [baselinePath(0, "desktop")]: 1000,
      [baselinePath(0, "mobile")]: 1000,
    },
  });

  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.calls[0].slice(result.calls[0].indexOf("--") + 1), [
    pagePath(0, ".md"),
    baselinePath(0, "desktop"),
    baselinePath(0, "mobile"),
  ]);
});

test("makes no outside calls when nothing needs probing", () => {
  const fake = makeFakeGit({});
  const { times, queries } = fetchLastChangedTimes([], {
    headRef: "HEAD",
    runGit: fake.runGit,
  });

  assert.equal(queries, 0);
  assert.deepEqual(fake.calls, []);
  assert.equal(times.size, 0);
});
