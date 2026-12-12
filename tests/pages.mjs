import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";

const docsDirectory = fileURLToPath(
  new URL("../src/content/docs/", import.meta.url),
);
const documentationExtensions = new Set([".md", ".mdx"]);
const localizedDirectories = new Set(["he"]);

function documentationFiles(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function documentationRoute(relativePath) {
  const segments = relativePath.split(sep);
  const filename = segments.pop().replace(/\.mdx?$/, "");
  if (filename !== "index") segments.push(filename);
  return segments.length === 0 ? "/" : `/${segments.join("/")}/`;
}

export function discoverDocumentationRoutes({
  docsDirectory: directory = docsDirectory,
} = {}) {
  return documentationFiles(directory)
    .map((file) => relative(directory, file))
    .filter((file) => documentationExtensions.has(file.match(/\.mdx?$/)?.[0]))
    .filter((file) => !localizedDirectories.has(file.split(sep)[0]))
    .map((file) => ({
      route: documentationRoute(file),
      baseline: file.replace(/\.mdx?$/, ""),
    }))
    .sort((left, right) => left.route.localeCompare(right.route));
}

export const pages = discoverDocumentationRoutes().map(({ route }) => route);
export const localizedPages = pages.map((path) =>
  path === "/" ? "/he/" : `/he${path}`,
);
export const auditedPages = [...pages, ...localizedPages];

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
