import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { discoverDocumentationRoutes } from "./pages.mjs";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const docsDirectory = join(repoRoot, "src", "content", "docs");

// Markdown link targets are not rendered, only the link text is: a commit
// that only rewrites link targets (for example fixing relative links to
// absolute ones) does not change the pixels, so a baseline captured before
// such a commit is still fresh. Every other content change is rendered.
function normalizedPageContent(content) {
  return content.replace(/(^|[^!])\]\([^)]*\)/g, "$1](#)");
}

function pagePathFor(docsRoot, baseline) {
  for (const extension of [".mdx", ".md"]) {
    const file = join(docsRoot, `${baseline}${extension}`);
    if (existsSync(file)) return file;
  }
  return null;
}

// The screenshot specs are generated for every documentation route, so every
// route must have both baseline images committed. A baseline is stale when
// the page's rendered content at the commit that captured the baselines
// differs from the page today. Only the commit that last touched each png is
// consulted, so a page change that does not render (a link target rewrite)
// is not a false positive.
export async function auditScreenshotBaselines({
  repoDirectory,
  docsRoot,
  runGit = (args) =>
    execFileSync("git", args, {
      cwd: repoDirectory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
} = {}) {
  const lastCommitFor = (relativePath) => {
    const output = runGit(["log", "-1", "--format=%H", "--", relativePath]);
    return output.trim() === "" ? null : output.trim();
  };
  const pageRenderingAt = (baselineCommit, pageRelative) => {
    const pageCommit = runGit([
      "rev-list",
      "-1",
      baselineCommit,
      "--",
      pageRelative,
    ]).trim();
    if (pageCommit === "") return null;
    return normalizedPageContent(
      runGit(["show", `${pageCommit}:${pageRelative}`]),
    );
  };

  const problems = [];
  for (const { route, baseline } of discoverDocumentationRoutes({
    docsDirectory: docsRoot,
  })) {
    const pageFile = pagePathFor(docsRoot, baseline);
    if (pageFile === null) {
      problems.push({ route, problem: "page file is missing" });
      continue;
    }
    const pageRelative = relative(repoDirectory, pageFile);
    const baselines = {
      "desktop.png": lastCommitFor(
        relative(
          repoDirectory,
          join(docsRoot, baseline, "screenshots", "desktop.png"),
        ),
      ),
      "mobile.png": lastCommitFor(
        relative(
          repoDirectory,
          join(docsRoot, baseline, "screenshots", "mobile.png"),
        ),
      ),
    };
    const missing = Object.entries(baselines)
      .filter(([, commit]) => commit === null)
      .map(([name]) => name);
    if (missing.length > 0) {
      problems.push({
        route,
        problem: `no committed baseline for ${missing.join(" and ")}`,
      });
      continue;
    }
    const head = normalizedPageContent(readFileSync(pageFile, "utf8"));
    const stale = Object.entries(baselines).filter(([, commit]) => {
      try {
        return pageRenderingAt(commit, pageRelative) !== head;
      } catch {
        // The page did not exist when this baseline was captured.
        return true;
      }
    });
    if (stale.length > 0) {
      problems.push({
        route,
        problem:
          `page content changed after its baselines were captured ` +
          `(${stale.map(([name]) => name).join(" and ")} do not match the page)`,
      });
    }
  }
  return problems;
}

async function makeGitRepository() {
  const directory = await mkdtemp(join(tmpdir(), "fideslayer-baseline-"));
  const git = (args, env = {}) =>
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
      {
        cwd: directory,
        stdio: "pipe",
        env: { ...process.env, ...env },
      },
    );
  git(["init", "-q"]);
  const commit = (message, date) =>
    git(["commit", "-q", "-m", message], {
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    });
  return { directory, git, commit };
}

test("flags a route whose rendered content changed after its baselines", async (t) => {
  const { directory, git, commit } = await makeGitRepository();
  t.after(() => rm(directory, { recursive: true, force: true }));
  const docsRoot = join(directory, "docs");
  await mkdir(join(docsRoot, "guides", "install", "screenshots"), {
    recursive: true,
  });
  await writeFile(
    join(docsRoot, "guides", "install.mdx"),
    "---\ntitle: Install\n---\n\nRun [the flow](/run/) now.\n",
  );
  await writeFile(
    join(docsRoot, "guides", "install", "screenshots", "desktop.png"),
    "a",
  );
  await writeFile(
    join(docsRoot, "guides", "install", "screenshots", "mobile.png"),
    "a",
  );
  git(["add", "-A"]);
  commit("capture baselines", "2021-01-01T00:00:00 +0000");

  await writeFile(
    join(docsRoot, "guides", "install.mdx"),
    "---\ntitle: Install\n---\n\nRun [the flow](/run/) and the report.\n",
  );
  git(["add", "-A"]);
  commit("change the page", "2022-01-01T00:00:00 +0000");

  const problems = await auditScreenshotBaselines({
    repoDirectory: directory,
    docsRoot,
  });
  assert.equal(problems.length, 1);
  assert.equal(problems[0].route, "/guides/install/");
  assert.match(problems[0].problem, /changed after its baselines/);
});

test("does not flag a route whose page only changed link targets", async (t) => {
  const { directory, git, commit } = await makeGitRepository();
  t.after(() => rm(directory, { recursive: true, force: true }));
  const docsRoot = join(directory, "docs");
  await mkdir(join(docsRoot, "quickstart", "screenshots"), { recursive: true });
  await writeFile(
    join(docsRoot, "quickstart.mdx"),
    "---\ntitle: Quickstart\n---\n\nSee [setup](./set-up-your-organization/).\n",
  );
  await writeFile(
    join(docsRoot, "quickstart", "screenshots", "desktop.png"),
    "a",
  );
  await writeFile(
    join(docsRoot, "quickstart", "screenshots", "mobile.png"),
    "a",
  );
  git(["add", "-A"]);
  commit("capture baselines", "2021-01-01T00:00:00 +0000");

  await writeFile(
    join(docsRoot, "quickstart.mdx"),
    "---\ntitle: Quickstart\n---\n\nSee [setup](/set-up-your-organization/).\n",
  );
  git(["add", "-A"]);
  commit("fix relative links", "2022-01-01T00:00:00 +0000");

  assert.deepEqual(
    await auditScreenshotBaselines({ repoDirectory: directory, docsRoot }),
    [],
  );
});

test("flags a route whose baselines are not committed", async (t) => {
  const { directory, git, commit } = await makeGitRepository();
  t.after(() => rm(directory, { recursive: true, force: true }));
  const docsRoot = join(directory, "docs");
  await mkdir(docsRoot, { recursive: true });
  await writeFile(join(docsRoot, "quickstart.mdx"), "---\ntitle: x\n---\n");
  git(["add", "-A"]);
  commit("page without baselines", "2021-01-01T00:00:00 +0000");

  const problems = await auditScreenshotBaselines({
    repoDirectory: directory,
    docsRoot,
  });
  assert.equal(problems.length, 1);
  assert.equal(problems[0].route, "/quickstart/");
  assert.match(
    problems[0].problem,
    /no committed baseline for desktop\.png and mobile\.png/,
  );
});

test("passes a route whose page and baselines land in the same commit", async (t) => {
  const { directory, git, commit } = await makeGitRepository();
  t.after(() => rm(directory, { recursive: true, force: true }));
  const docsRoot = join(directory, "docs");
  await mkdir(join(docsRoot, "index", "screenshots"), { recursive: true });
  await writeFile(join(docsRoot, "index.mdx"), "---\ntitle: Home\n---\n");
  await writeFile(join(docsRoot, "index", "screenshots", "desktop.png"), "a");
  await writeFile(join(docsRoot, "index", "screenshots", "mobile.png"), "a");
  git(["add", "-A"]);
  commit("page and baselines together", "2021-01-01T00:00:00 +0000");

  assert.deepEqual(
    await auditScreenshotBaselines({ repoDirectory: directory, docsRoot }),
    [],
  );
});

test("runs a fixed number of git calls per route for many routes", async () => {
  const docsRoot = await mkdtemp(join(tmpdir(), "fideslayer-baseline-many-"));
  const calls = [];
  try {
    for (let index = 0; index < 120; index += 1) {
      await writeFile(
        join(docsRoot, `route-${String(index).padStart(3, "0")}.mdx`),
        "---\ntitle: x\n---\n",
      );
    }
    const problems = await auditScreenshotBaselines({
      repoDirectory: docsRoot,
      docsRoot,
      runGit: (args) => {
        calls.push(args.join(" "));
        if (args[0] === "show") return "---\ntitle: x\n---\n";
        if (args[0] === "rev-list") return "abcdef0123456789\n";
        return "abcdef0123456789\n"; // log -1 probes
      },
    });
    assert.deepEqual(problems, []);
    // Per route: one commit probe per png, plus one rev-list and one blob
    // probe per png to compare the page rendering at capture time.
    assert.equal(calls.length, 720);
  } finally {
    await rm(docsRoot, { recursive: true, force: true });
  }
});

test("every documentation route has a fresh committed screenshot baseline", async () => {
  const problems = await auditScreenshotBaselines({
    repoDirectory: repoRoot,
    docsRoot: docsDirectory,
  });
  assert.deepEqual(
    problems,
    [],
    `stale or missing screenshot baselines:\n${problems
      .map(({ route, problem }) => `  ${route}: ${problem}`)
      .join("\n")}`,
  );
});
