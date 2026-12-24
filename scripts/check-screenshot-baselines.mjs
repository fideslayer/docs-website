import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { discoverDocumentationRoutes } from "../tests/pages.mjs";

const docsDirectory = "src/content/docs";
const screenshotProjects = ["desktop", "mobile"];
const pageExtensions = [".md", ".mdx"];

/**
 * List the baseline obligations for the docs pages a range of commits changed.
 *
 * `changed(path)` reports whether a repository path changed in the checked
 * range. Each obligation records the changed page path plus the baseline image
 * paths that must carry a committed screenshot for every project.
 */
export function findBaselineObligations({ pages, changed }) {
  const obligations = [];

  for (const page of pages) {
    const pageCandidates = pageExtensions.map(
      (extension) => `${docsDirectory}/${page.baseline}${extension}`,
    );
    const changedPage = pageCandidates.find((candidate) => changed(candidate));
    if (changedPage === undefined) continue;

    obligations.push({
      route: page.route,
      pagePath: changedPage,
      baselinePaths: screenshotProjects.map(
        (project) =>
          `${docsDirectory}/${page.baseline}/screenshots/${project}.png`,
      ),
    });
  }

  return obligations;
}

/**
 * Report every obligation whose baseline image was never committed (missing)
 * or whose baseline is older than the page (stale).
 *
 * `times` maps a repository path to the last commit time in unix seconds for
 * that path (built by a single batched git call, see fetchLastChangedTimes).
 * Paths absent from the map were never committed.
 */
export function findBaselineProblems({ obligations, changed, times }) {
  const problems = [];

  for (const obligation of obligations) {
    const pageTime = times.get(obligation.pagePath) ?? null;

    obligation.baselinePaths.forEach((baseline, index) => {
      const project = screenshotProjects[index];
      const baselineTime = times.get(baseline) ?? null;
      if (baselineTime === null) {
        problems.push(
          `${obligation.route} changed but has no committed ${project} screenshot baseline (${baseline}). Run "pnpm run screenshots:update".`,
        );
      } else if (!changed(baseline)) {
        problems.push(
          `${obligation.route} changed but its ${project} screenshot baseline (${baseline}) did not. Run "pnpm run screenshots:update".`,
        );
      } else if (pageTime !== null && pageTime > baselineTime) {
        problems.push(
          `${obligation.route} has a stale ${project} screenshot baseline (${baseline}): the page last changed at ${pageTime} but the baseline last changed at ${baselineTime}. Run "pnpm run screenshots:update".`,
        );
      }
    });
  }

  return problems;
}

function git(args) {
  return execFileSync("git", args, {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/**
 * Map each of `paths` to the last commit time that touched it, using a single
 * batched `git log --name-only` call regardless of how many paths are given.
 *
 * Returns the Map of path -> last-changed unix seconds (paths with no commit
 * are absent) and the number of outside calls made, so tests can assert a
 * fixed number of outside calls independent of the item count.
 */
export function fetchLastChangedTimes(paths, { headRef, runGit = git } = {}) {
  const times = new Map();
  if (paths.length === 0) return { times, queries: 0 };

  const output = runGit([
    "log",
    "--format=%ct",
    "--name-only",
    headRef,
    "--",
    ...paths,
  ]);
  let currentTime = null;
  for (const line of output.split("\n")) {
    if (/^\d+$/.test(line)) {
      currentTime = Number(line);
    } else if (line !== "" && !times.has(line)) {
      // `git log` walks commits newest first, so the first listing of a path
      // is its most recent change.
      times.set(line, currentTime);
    }
  }

  return { times, queries: 1 };
}

function isMainModule() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === process.argv[1]
  );
}

if (isMainModule()) {
  // Usage: check-screenshot-baselines.sh [baseRef] [headRef]
  const headRef = process.argv[3] ?? "HEAD";
  let base = process.argv[2];
  if (base === undefined) {
    for (const candidate of ["origin/main", "main"]) {
      try {
        base = git(["merge-base", "HEAD", candidate]);
        break;
      } catch {
        base = undefined;
      }
    }
  }
  if (base === undefined) {
    console.error(
      "Could not determine a base ref; pass one as the first argument.",
    );
    process.exit(1);
  }

  const changedPaths = new Set(
    git(["diff", "--name-only", `${base}...${headRef}`, "--", docsDirectory])
      .split("\n")
      .filter(Boolean),
  );

  const pages = discoverDocumentationRoutes();
  const obligations = findBaselineObligations({
    pages,
    changed: (path) => changedPaths.has(path),
  });
  const probedPaths = obligations.flatMap((obligation) => [
    obligation.pagePath,
    ...obligation.baselinePaths,
  ]);
  // One batched git log call for every probed path, no matter how many pages
  // the range changed.
  const { times, queries } = fetchLastChangedTimes(probedPaths, { headRef });
  const problems = findBaselineProblems({
    obligations,
    changed: (path) => changedPaths.has(path),
    times,
  });

  if (problems.length > 0) {
    console.error(
      `Screenshot baseline check failed (${base}...${headRef}): ${problems.length} problem(s) for the changed documentation routes (${queries} git queries):`,
    );
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }

  console.log(
    `All documentation routes changed in ${base}...${headRef} have up-to-date committed screenshot baselines (${queries} git queries).`,
  );
}
