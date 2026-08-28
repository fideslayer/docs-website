import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

function runSyncAssets(assetsRoot, { required = false } = {}) {
  return execFileAsync(
    process.execPath,
    [script, ...(required ? ["--required"] : [])],
    {
      cwd: root,
      env: { ...process.env, ASSETS_REPO_DIR: assetsRoot },
    },
  );
}

test("keeps the checked-in fallback when the canonical asset is absent", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(root, "src", "assets", "fideslayer-mark.svg");
    const original = await readFile(destination);
    const { stderr } = await runSyncAssets(assetsRoot);

    assert.match(stderr, /Canonical assets repository not found/);
    assert.deepEqual(await readFile(destination), original);
  });
});

test("requires the canonical asset when --required is set", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    await assert.rejects(
      runSyncAssets(assetsRoot, { required: true }),
      /Canonical assets repository is unavailable/,
    );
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

test("synchronizes an available canonical asset", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(root, "src", "assets", "fideslayer-mark.svg");
    const original = await readFile(destination);

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await writeFile(source, "<svg>canonical asset</svg>");

    try {
      const { stdout } = await runSyncAssets(assetsRoot);

      assert.match(stdout, /Synchronized/);
      assert.equal(
        await readFile(destination, "utf8"),
        "<svg>canonical asset</svg>",
      );
    } finally {
      await writeFile(destination, original);
    }
  });
});
