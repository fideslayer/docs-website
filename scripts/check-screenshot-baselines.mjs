import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { discoverDocumentationRoutes } from "../tests/pages.mjs";

const docsDirectory = "src/content/docs";
const screenshotProjects = ["desktop", "mobile"];
const pageExtensions = [".md", ".mdx"];

/**
 * Compare the docs page manifest with committed screenshot baselines for the
 * pages a range of commits changed.
 *
 * `changed(path)` reports whether a repository path changed in the checked
 * range. `lastChanged(path)` returns the last commit time in unix seconds for
 * a repository path, or null when the path has no commit (never committed).
 *
 * Reports every page the range changed whose baseline image was never
 * committed (missing) or whose baseline is older than the page (stale).
 * Pages the range did not touch carry no baseline obligation, so pre-existing
 * staleness on the base branch does not fail the check.
 *
 * Returns the problems and the number of `lastChanged` queries made, so tests
 * can assert a fixed number of outside calls.
 */
export function findBaselineProblems({ pages, changed, lastChanged }) {
  const problems = [];
  let queries = 0;

  for (const page of pages) {
    const pageCandidates = pageExtensions.map(
      (extension) => `${docsDirectory}/${page.baseline}${extension}`,
    );
    const changedPage = pageCandidates.find((candidate) => changed(candidate));
    if (changedPage === undefined) continue;

    queries += 1;
    const pageTime = lastChanged(changedPage);

    for (const project of screenshotProjects) {
      queries += 1;
      const baseline = `${docsDirectory}/${page.baseline}/screenshots/${project}.png`;
      const baselineTime = lastChanged(baseline);
      if (baselineTime === null) {
        problems.push(
          `${page.route} changed but has no committed ${project} screenshot baseline (${baseline}). Run "pnpm run screenshots:update".`,
        );
      } else if (!changed(baseline)) {
        problems.push(
          `${page.route} changed but its ${project} screenshot baseline (${baseline}) did not. Run "pnpm run screenshots:update".`,
        );
      } else if (pageTime !== null && pageTime > baselineTime) {
        problems.push(
          `${page.route} has a stale ${project} screenshot baseline (${baseline}): the page last changed at ${pageTime} but the baseline last changed at ${baselineTime}. Run "pnpm run screenshots:update".`,
        );
      }
    }
  }

  return { problems, queries };
}

function git(args) {
  return execFileSync("git", args, {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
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
  const lastChanged = (path) => {
    const output = git(["log", "-1", "--format=%ct", headRef, "--", path]);
    return output === "" ? null : Number(output);
  };

  const pages = discoverDocumentationRoutes();
  const { problems, queries } = findBaselineProblems({
    pages,
    changed: (path) => changedPaths.has(path),
    lastChanged,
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
