import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const script = join(root, "scripts", "sync-assets.mjs");

async function withTemporaryAssets(callback) {
  const assetsRoot = await mkdtemp(join(tmpdir(), "fideslayer-assets-"));
  try {
    await callback(assetsRoot);
  } finally {
    await rm(assetsRoot, { force: true, recursive: true });
  }
}

function runSyncAssets(assetsRoot) {
  return execFileAsync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, ASSETS_REPO_DIR: assetsRoot },
  });
}

test("keeps the checked-in fallback when the canonical asset is absent", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const { stderr } = await runSyncAssets(assetsRoot);

    assert.match(stderr, /Canonical assets repository not found/);
  });
});

test("fails instead of masking an unreadable canonical asset", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    await mkdir(join(assetsRoot, "logos", "fideslayer-placeholder.svg"), {
      recursive: true,
    });

    await assert.rejects(runSyncAssets(assetsRoot), /EISDIR/);
  });
});
