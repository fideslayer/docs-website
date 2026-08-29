import { copyFile, lstat, mkdir, readFile } from "node:fs/promises";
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

function isBlankAsset(asset) {
  return asset.toString("utf8").trim().length === 0;
}

async function readRegularFile(file, description) {
  if (!(await lstat(file)).isFile()) {
    throw new Error(`${description} must be a regular file at ${file}.`);
  }
  return readFile(file);
}

async function readOptionalWritableDestination(file) {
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
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) {
    throw new Error(
      `Logo destination directory must be a real directory at ${directory}.`,
    );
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
  if (isBlankAsset(fallback)) {
    throw new Error(`Checked-in logo fallback is empty at ${destination}.`);
  }

  console.warn(
    `Canonical assets repository not found at ${source}; keeping the checked-in logo fallback.`,
  );
  process.exit(0);
}

if (isBlankAsset(canonical)) {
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
await copyFile(source, destination);
console.log(
  `Synchronized ${path.relative(root, source)} -> ${path.relative(root, destination)}`,
);
