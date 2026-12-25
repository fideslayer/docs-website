import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const scriptSource = fileURLToPath(
  new URL("./check-baseline-freshness.sh", import.meta.url),
);
const page = "src/content/docs/guide.mdx";
const baseline = "src/content/docs/guide/screenshots/desktop.png";
const oldLink = "[Gate](/quickstart/#gate)";
const newLink = "[Gate](/getting-started/quickstart/#gate)";

async function git(cwd, ...args) {
  return execFileAsync("git", args, { cwd });
}

async function write(dir, file, content) {
  await mkdir(join(dir, dirname(file)), { recursive: true });
  await writeFile(join(dir, file), content);
}

async function commit(dir, files) {
  for (const [file, content] of Object.entries(files)) {
    await write(dir, file, content);
  }
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "change");
}

// Repo with origin/main at the base commit and a feature branch checked out.
async function makeRepo(t) {
  const dir = await mkdtemp(join(tmpdir(), "baseline-freshness-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await git(dir, "init", "-q");
  await git(dir, "config", "user.email", "test@example.invalid");
  await git(dir, "config", "user.name", "test");
  await git(dir, "config", "commit.gpgsign", "false");
  await mkdir(join(dir, "scripts"));
  await copyFile(
    scriptSource,
    join(dir, "scripts/check-baseline-freshness.sh"),
  );
  await commit(dir, {
    [page]: `# Guide\n\n${oldLink}\n`,
    [baseline]: "png-v1",
  });
  await git(dir, "update-ref", "refs/remotes/origin/main", "HEAD");
  await git(dir, "checkout", "-q", "-b", "feature");
  return dir;
}

async function runGuard(dir) {
  try {
    const { stdout, stderr } = await execFileAsync(
      "sh",
      ["scripts/check-baseline-freshness.sh"],
      { cwd: dir },
    );
    return { code: 0, output: stdout + stderr };
  } catch (error) {
    return { code: error.code, output: `${error.stdout}${error.stderr}` };
  }
}

test("text edit without refreshed baselines fails and names the page", async (t) => {
  const dir = await makeRepo(t);
  await commit(dir, { [page]: "# Guide\n\nNew paragraph.\n" });
  const result = await runGuard(dir);
  assert.equal(result.code, 1);
  assert.match(
    result.output,
    /stale baselines: src\/content\/docs\/guide\.mdx/,
  );
});

test("link-only edit does not trip the guard", async (t) => {
  const dir = await makeRepo(t);
  await commit(dir, { [page]: `# Guide\n\n${newLink}\n` });
  const result = await runGuard(dir);
  assert.equal(result.code, 0, result.output);
});

test("link edit plus text edit still fails", async (t) => {
  const dir = await makeRepo(t);
  await commit(dir, { [page]: `# Guide\n\n${newLink}\n\nNew paragraph.\n` });
  const result = await runGuard(dir);
  assert.equal(result.code, 1);
  assert.match(result.output, /guide\.mdx/);
});

test("text edit with refreshed baselines passes", async (t) => {
  const dir = await makeRepo(t);
  await commit(dir, {
    [page]: "# Guide\n\nNew paragraph.\n",
    [baseline]: "png-v2",
  });
  const result = await runGuard(dir);
  assert.equal(result.code, 0, result.output);
});

test("text edit after baselines were recorded fails", async (t) => {
  const dir = await makeRepo(t);
  await commit(dir, {
    [page]: "# Guide\n\nNew paragraph.\n",
    [baseline]: "png-v2",
  });
  await commit(dir, { [page]: "# Guide\n\nNewer paragraph.\n" });
  const result = await runGuard(dir);
  assert.equal(result.code, 1);
  assert.match(
    result.output,
    /stale baselines: src\/content\/docs\/guide\.mdx/,
  );
});
