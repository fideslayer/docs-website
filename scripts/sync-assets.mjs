import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = process.env.ASSETS_REPO_DIR
  ? path.resolve(root, process.env.ASSETS_REPO_DIR)
  : path.resolve(root, "../assets");
const source = path.join(sourceRoot, "logos", "fideslayer-placeholder.svg");
const destination = process.env.ASSETS_DESTINATION
  ? path.resolve(root, process.env.ASSETS_DESTINATION)
  : path.join(root, "src", "assets", "fideslayer-mark.svg");
const required = process.argv.includes("--required");

function assetText(asset, description) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(asset);
  } catch {
    throw new Error(`${description} must be valid UTF-8.`);
  }
}

function isBlankAsset(asset, description) {
  return assetText(asset, description).trim().length === 0;
}

async function ensureRealDirectory(directory, description) {
  const { root } = path.parse(directory);
  let currentDirectory = root;
  for (const segment of directory.slice(root.length).split(path.sep)) {
    if (!segment) continue;
    currentDirectory = path.join(currentDirectory, segment);
    if (!(await lstat(currentDirectory)).isDirectory()) {
      throw new Error(
        `${description} must be a real directory at ${currentDirectory}.`,
      );
    }
  }
}

async function readRegularFile(file, description) {
  await ensureRealDirectory(
    path.dirname(file),
    `${description} parent directory`,
  );
  const stats = await lstat(file);
  if (!stats.isFile()) {
    throw new Error(`${description} must be a regular file at ${file}.`);
  }
  if (stats.nlink > 1) {
    throw new Error(`${description} must not be a hard link at ${file}.`);
  }
  return readFile(file);
}

async function readOptionalWritableDestination(file) {
  await ensureRealDirectory(path.dirname(file), "Logo destination directory");
  try {
    const stats = await lstat(file);
    if (!stats.isFile()) {
      throw new Error(`Logo destination must be a regular file at ${file}.`);
    }
    if (stats.nlink > 1) {
      throw new Error(`Logo destination must not be a hard link at ${file}.`);
    }
    return readFile(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function ensureWritableDestinationDirectory(directory) {
  const { root } = path.parse(directory);
  let currentDirectory = root;
  for (const segment of directory.slice(root.length).split(path.sep)) {
    if (!segment) continue;
    currentDirectory = path.join(currentDirectory, segment);
    await mkdir(currentDirectory).catch((error) => {
      if (error.code !== "EEXIST") throw error;
    });
    if (!(await lstat(currentDirectory)).isDirectory()) {
      throw new Error(
        `Logo destination directory must be a real directory at ${currentDirectory}.`,
      );
    }
  }
}

async function replaceDestinationAtomically(asset, destinationFile) {
  const destinationDirectory = path.dirname(destinationFile);
  const temporaryDirectory = await mkdtemp(
    path.join(destinationDirectory, ".fideslayer-logo-"),
  );
  const temporaryFile = path.join(temporaryDirectory, "fideslayer-mark.svg");

  try {
    await writeFile(temporaryFile, asset);
    await rename(temporaryFile, destinationFile);
  } finally {
    await rm(temporaryDirectory, { force: true, recursive: true });
  }
}

let canonical;
try {
  canonical = await readRegularFile(source, "Canonical logo asset");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  if (required) {
    throw new Error(
      `Canonical assets repository is unavailable at ${source}: ${error.message}`,
    );
  }

  let fallback;
  try {
    fallback = await readRegularFile(destination, "Checked-in logo fallback");
  } catch (fallbackError) {
    throw new Error(
      `Checked-in logo fallback is unavailable at ${destination}: ${fallbackError.message}`,
    );
  }
  if (isBlankAsset(fallback, "Checked-in logo fallback")) {
    throw new Error(`Checked-in logo fallback is empty at ${destination}.`);
  }

  console.warn(
    `Canonical assets repository not found at ${source}; keeping the checked-in logo fallback.`,
  );
  process.exit(0);
}

if (isBlankAsset(canonical, "Canonical logo asset")) {
  throw new Error(`Canonical logo asset is empty at ${source}.`);
}

await ensureWritableDestinationDirectory(path.dirname(destination));
const existingDestination = await readOptionalWritableDestination(destination);
if (existingDestination?.equals(canonical)) {
  console.log(
    `Logo asset is already synchronized at ${path.relative(root, destination)}`,
  );
  process.exit(0);
}
await replaceDestinationAtomically(canonical, destination);
console.log(
  `Synchronized ${path.relative(root, source)} -> ${path.relative(root, destination)}`,
);
