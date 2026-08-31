import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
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

async function runSyncAssets(
  assetsRoot,
  { destination, environment = {}, required = false } = {},
) {
  const resolvedAssetsRoot = await realpath(assetsRoot);
  const resolvedDestination = destination
    ? join(resolvedAssetsRoot, relative(assetsRoot, destination))
    : join(resolvedAssetsRoot, "output", "fideslayer-mark.svg");
  return execFileAsync(
    process.execPath,
    [script, ...(required ? ["--required"] : [])],
    {
      cwd: root,
      env: {
        ...process.env,
        ...environment,
        ...(resolvedDestination
          ? { ASSETS_DESTINATION: resolvedDestination }
          : {}),
        ASSETS_REPO_DIR: resolvedAssetsRoot,
      },
    },
  );
}

test("keeps the checked-in fallback when the canonical asset is absent", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    await mkdir(join(assetsRoot, "output"), { recursive: true });
    await writeFile(destination, "<svg>fallback asset</svg>");
    const { stderr } = await runSyncAssets(assetsRoot, { destination });

    assert.match(stderr, /Canonical assets repository not found/);
    assert.equal(
      await readFile(destination, "utf8"),
      "<svg>fallback asset</svg>",
    );
  });
});

test("fails when neither the canonical asset nor fallback exists", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback is unavailable/,
    );
  });
});

test("fails with a portable error when the checked-in fallback is not a regular file", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    await mkdir(destination, { recursive: true });

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback must be a regular file/,
    );
  });
});

test("fails when the checked-in fallback is blank", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    await mkdir(join(assetsRoot, "output"), { recursive: true });
    await writeFile(destination, " \n\t ");

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback is empty/,
    );
  });
});

test("fails when the checked-in fallback is not valid UTF-8", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    await mkdir(join(assetsRoot, "output"), { recursive: true });
    await writeFile(destination, Buffer.from([0xc3, 0x28]));

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback must be valid UTF-8/,
    );
  });
});

test("rejects a hard-linked checked-in fallback without reading its peer", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const peer = join(assetsRoot, "outside", "fallback.svg");
    const fallback = "<svg>fallback asset</svg>";

    await Promise.all([
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await writeFile(peer, fallback);
    await link(peer, destination);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback must not be a hard link/,
    );
    assert.equal(await readFile(peer, "utf8"), fallback);
  });
});

test("rejects a symlinked checked-in fallback without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const target = join(assetsRoot, "outside", "fallback.svg");
    const fallback = "<svg>fallback asset</svg>";

    await Promise.all([
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(target, fallback),
      symlink(target, destination),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback must be a regular file/,
    );
    assert.equal(await readFile(target, "utf8"), fallback);
  });
});

test("rejects a symlinked checked-in fallback parent without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(
      assetsRoot,
      "output",
      "nested",
      "fideslayer-mark.svg",
    );
    const outsideDestination = join(
      assetsRoot,
      "outside",
      "fideslayer-mark.svg",
    );

    await Promise.all([
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await symlink(
      join(assetsRoot, "outside"),
      join(assetsRoot, "output", "nested"),
    );

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback parent directory must be a real directory/,
    );
    await assert.rejects(readFile(outsideDestination, "utf8"), /ENOENT/);
  });
});

test("rejects a regular file in the checked-in fallback parent path", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    await writeFile(join(assetsRoot, "output"), "not a directory");

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Checked-in logo fallback parent directory must be a real directory/,
    );
  });
});

test("requires the canonical asset when --required is set", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination, required: true }),
      /Canonical assets repository is unavailable/,
    );
    await assert.rejects(readFile(destination, "utf8"), /ENOENT/);
  });
});

test("does not replace a checked-in fallback when required canonical assets are absent", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const fallback = "<svg>checked-in fallback</svg>";

    await mkdir(join(assetsRoot, "output"), { recursive: true });
    await writeFile(destination, fallback);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination, required: true }),
      /Canonical assets repository is unavailable/,
    );
    assert.equal(await readFile(destination, "utf8"), fallback);
  });
});

test("fails with a portable error when the canonical asset is not a regular file", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    await mkdir(join(assetsRoot, "logos", "fideslayer-placeholder.svg"), {
      recursive: true,
    });

    await assert.rejects(
      runSyncAssets(assetsRoot),
      /Canonical logo asset must be a regular file/,
    );
  });
});

test("fails when the canonical asset is blank", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await writeFile(source, " \n\t ");

    await assert.rejects(
      runSyncAssets(assetsRoot),
      /Canonical logo asset is empty/,
    );
  });
});

test("fails when the canonical asset is not valid UTF-8", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await writeFile(source, Buffer.from([0xc3, 0x28]));

    await assert.rejects(
      runSyncAssets(assetsRoot),
      /Canonical logo asset must be valid UTF-8/,
    );
  });
});

test("rejects a symlinked canonical logo asset without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const target = join(assetsRoot, "outside", "canonical.svg");

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(target, "<svg>outside canonical asset</svg>"),
      symlink(target, source),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Canonical logo asset must be a regular file/,
    );
    assert.equal(
      await readFile(target, "utf8"),
      "<svg>outside canonical asset</svg>",
    );
  });
});

test("rejects a hard-linked canonical logo asset without modifying its peer", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const peer = join(assetsRoot, "outside", "canonical.svg");
    const canonicalAsset = "<svg>canonical asset</svg>";

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await writeFile(peer, canonicalAsset);
    await link(peer, source);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Canonical logo asset must not be a hard link/,
    );
    assert.equal(await readFile(peer, "utf8"), canonicalAsset);
  });
});

test("rejects a symlinked canonical logo parent directory without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const outsideSource = join(
      assetsRoot,
      "outside",
      "fideslayer-placeholder.svg",
    );

    await Promise.all([
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
      mkdir(join(assetsRoot, "output"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(outsideSource, "<svg>outside canonical asset</svg>"),
      symlink(join(assetsRoot, "outside"), join(assetsRoot, "logos")),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Canonical logo asset parent directory must be a real directory/,
    );
    await assert.rejects(readFile(destination, "utf8"), /ENOENT/);
  });
});

test("rejects a symlinked canonical assets root without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const canonicalRoot = join(assetsRoot, "canonical-assets");
    const linkedRoot = join(assetsRoot, "linked-assets");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const source = join(canonicalRoot, "logos", "fideslayer-placeholder.svg");

    await mkdir(join(canonicalRoot, "logos"), { recursive: true });
    await Promise.all([
      writeFile(source, "<svg>outside canonical asset</svg>"),
      symlink(canonicalRoot, linkedRoot),
    ]);

    await assert.rejects(
      execFileAsync(process.execPath, [script], {
        cwd: root,
        env: {
          ...process.env,
          ASSETS_DESTINATION: destination,
          ASSETS_REPO_DIR: linkedRoot,
        },
      }),
      /Canonical logo asset parent directory must be a real directory/,
    );
    await assert.rejects(readFile(destination, "utf8"), /ENOENT/);
  });
});

test("rejects a canonical assets root that is not a directory", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const assetsRootFile = join(assetsRoot, "canonical-assets-file");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");

    await Promise.all([
      writeFile(assetsRootFile, "not a directory"),
      mkdir(join(assetsRoot, "output"), { recursive: true }),
    ]);
    await writeFile(destination, "<svg>fallback asset</svg>");

    await assert.rejects(
      execFileAsync(process.execPath, [script], {
        cwd: root,
        env: {
          ...process.env,
          ASSETS_DESTINATION: destination,
          ASSETS_REPO_DIR: assetsRootFile,
        },
      }),
      /Canonical logo asset parent directory must be a real directory/,
    );
    assert.equal(
      await readFile(destination, "utf8"),
      "<svg>fallback asset</svg>",
    );
  });
});

test("synchronizes an available canonical asset", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await writeFile(source, "<svg>canonical asset</svg>");

    const { stdout } = await runSyncAssets(assetsRoot, { destination });

    assert.match(stdout, /Synchronized/);
    assert.equal(
      await readFile(destination, "utf8"),
      "<svg>canonical asset</svg>",
    );
    assert.deepEqual(
      (await readdir(join(assetsRoot, "output"))).filter((entry) =>
        entry.startsWith(".fideslayer-logo-"),
      ),
      [],
      "synchronization must remove its same-directory atomic-write staging area",
    );
  });
});

test("isolates the default destination from inherited test environment", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const defaultDestination = join(
      assetsRoot,
      "output",
      "fideslayer-mark.svg",
    );
    const inheritedDestination = join(
      assetsRoot,
      "inherited",
      "fideslayer-mark.svg",
    );
    const canonicalAsset = "<svg>canonical asset</svg>";

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await writeFile(source, canonicalAsset);

    await runSyncAssets(assetsRoot, {
      environment: { ASSETS_DESTINATION: inheritedDestination },
    });

    assert.equal(await readFile(defaultDestination, "utf8"), canonicalAsset);
    await assert.rejects(readFile(inheritedDestination, "utf8"), /ENOENT/);
  });
});

test("creates missing destination parent directories for an available canonical asset", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(
      assetsRoot,
      "output",
      "nested",
      "fideslayer-mark.svg",
    );

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await writeFile(source, "<svg>canonical asset</svg>");

    await runSyncAssets(assetsRoot, { destination });

    assert.equal(
      await readFile(destination, "utf8"),
      "<svg>canonical asset</svg>",
    );
  });
});

test("fails with a portable error when a destination parent path is a file", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(
      assetsRoot,
      "output",
      "nested",
      "fideslayer-mark.svg",
    );

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await Promise.all([
      writeFile(source, "<svg>canonical asset</svg>"),
      writeFile(join(assetsRoot, "output"), "not a directory"),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination directory must be a real directory/,
    );
    assert.equal(
      await readFile(join(assetsRoot, "output"), "utf8"),
      "not a directory",
    );
  });
});

test("fails with a portable error when the logo destination is not a regular file", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await Promise.all([
      writeFile(source, "<svg>canonical asset</svg>"),
      mkdir(destination, { recursive: true }),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination must be a regular file/,
    );
  });
});

test("rejects a hard-linked logo destination without rewriting its peer", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const peer = join(assetsRoot, "outside", "peer.svg");

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(source, "<svg>canonical asset</svg>"),
      writeFile(peer, "<svg>peer asset</svg>"),
    ]);
    await link(peer, destination);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination must not be a hard link/,
    );
    assert.equal(await readFile(peer, "utf8"), "<svg>peer asset</svg>");
  });
});

test("rejects a synchronized hard-linked logo destination without rewriting its peer", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const peer = join(assetsRoot, "outside", "peer.svg");
    const canonicalAsset = "<svg>canonical asset</svg>";

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(source, canonicalAsset),
      writeFile(peer, canonicalAsset),
    ]);
    await link(peer, destination);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination must not be a hard link/,
    );
    assert.equal(await readFile(peer, "utf8"), canonicalAsset);
  });
});

test("rejects a symlinked logo destination without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const target = join(assetsRoot, "outside", "target.svg");

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(source, "<svg>canonical asset</svg>"),
      writeFile(target, "<svg>outside asset</svg>"),
      symlink(target, destination),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination must be a regular file/,
    );
    assert.equal(await readFile(target, "utf8"), "<svg>outside asset</svg>");
  });
});

test("rejects a nested symlinked logo destination parent without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(
      assetsRoot,
      "output",
      "nested",
      "fideslayer-mark.svg",
    );
    const outsideDestination = join(
      assetsRoot,
      "outside",
      "nested",
      "fideslayer-mark.svg",
    );

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "output"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(source, "<svg>canonical asset</svg>"),
      symlink(
        join(assetsRoot, "outside"),
        join(assetsRoot, "output", "nested"),
      ),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination directory must be a real directory/,
    );
    await assert.rejects(readFile(outsideDestination, "utf8"), /ENOENT/);
  });
});

test("rejects a symlinked logo destination directory without following it", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const outsideDestination = join(
      assetsRoot,
      "outside",
      "fideslayer-mark.svg",
    );

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(source, "<svg>canonical asset</svg>"),
      symlink(join(assetsRoot, "outside"), join(assetsRoot, "output")),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination directory must be a real directory/,
    );
    await assert.rejects(readFile(outsideDestination, "utf8"), /ENOENT/);
  });
});

test("rejects a symlinked synchronized logo destination parent", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const outsideDestination = join(
      assetsRoot,
      "outside",
      "fideslayer-mark.svg",
    );
    const canonicalAsset = "<svg>canonical asset</svg>";

    await Promise.all([
      mkdir(join(assetsRoot, "logos"), { recursive: true }),
      mkdir(join(assetsRoot, "outside"), { recursive: true }),
    ]);
    await Promise.all([
      writeFile(source, canonicalAsset),
      writeFile(outsideDestination, canonicalAsset),
      symlink(join(assetsRoot, "outside"), join(assetsRoot, "output")),
    ]);

    await assert.rejects(
      runSyncAssets(assetsRoot, { destination }),
      /Logo destination directory must be a real directory/,
    );
    assert.equal(await readFile(outsideDestination, "utf8"), canonicalAsset);
  });
});

test("does not rewrite a synchronized canonical asset", async () => {
  await withTemporaryAssets(async (assetsRoot) => {
    const source = join(assetsRoot, "logos", "fideslayer-placeholder.svg");
    const destination = join(assetsRoot, "output", "fideslayer-mark.svg");
    const canonicalAsset = "<svg>canonical asset</svg>";
    const expectedTimestamp = new Date("2001-01-01T00:00:00.000Z");

    await mkdir(join(assetsRoot, "logos"), { recursive: true });
    await mkdir(join(assetsRoot, "output"), { recursive: true });
    await Promise.all([
      writeFile(source, canonicalAsset),
      writeFile(destination, canonicalAsset),
    ]);
    await utimes(destination, expectedTimestamp, expectedTimestamp);

    const { stdout } = await runSyncAssets(assetsRoot, { destination });

    assert.match(stdout, /Logo asset is already synchronized/);
    assert.equal(await readFile(destination, "utf8"), canonicalAsset);
    assert.equal(
      (await stat(destination)).mtime.toISOString(),
      expectedTimestamp.toISOString(),
      "a synchronized destination must not be rewritten",
    );
  });
});
