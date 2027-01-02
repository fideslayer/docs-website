import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { discoverDocumentationRoutes } from "../../tests/pages.mjs";

/* A dedicated error type so consumers (tests, CI scripts) can tell a stale
   hardcoded-route failure apart from any other build or test error. */
export class HardcodedRouteError extends Error {
  constructor(message) {
    super(message);
    this.name = "HardcodedRouteError";
  }
}

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const repositoryTestsDirectory = join(repositoryRoot, "tests");

/* Matches any quoted string literal (single, double, or template). */
const stringLiteralPattern =
  /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

function isRouteLiteral(literal) {
  // Only absolute site paths: no protocol-relative URLs, whitespace, external
  // URLs, or interpolated template parts (those are computed at run time).
  return (
    literal.startsWith("/") &&
    !literal.startsWith("//") &&
    !literal.includes("${") &&
    !/\s/.test(literal) &&
    !literal.includes("://")
  );
}

function routeExists(literal, knownRoutes) {
  // Browsers and Astro resolve "/foo" to "/foo/"; accept either spelling.
  const path = literal.split(/[?#]/, 1)[0];
  if (path === "/" || knownRoutes.has(path)) return true;
  const alternative = path.endsWith("/") ? path.slice(0, -1) : `${path}/`;
  return knownRoutes.has(alternative);
}

export function findHardcodedRouteViolations(source, file, routes) {
  const knownRoutes = new Set(routes);
  const violations = [];
  const lines = source.split("\n");
  lines.forEach((line, index) => {
    for (const match of line.matchAll(stringLiteralPattern)) {
      const literal = match[0].slice(1, -1);
      if (!isRouteLiteral(literal) || routeExists(literal, knownRoutes))
        continue;
      violations.push(
        `${file}:${index + 1}: hardcoded docs route "${literal}" does not exist in the source pages. Derive the route at run time (see tests/wcag/built-routes.mjs or tests/pages.mjs) instead of pinning a path that a docs move can retire.`,
      );
    }
  });
  return violations;
}

function specFiles(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".spec.mjs"))
    .map((entry) => join(entry.parentPath, entry.name));
}

export function checkHardcodedRoutes({
  testsDirectory = repositoryTestsDirectory,
  routes = discoverDocumentationRoutes().map(({ route }) => route),
} = {}) {
  const violations = specFiles(testsDirectory).flatMap((file) =>
    findHardcodedRouteViolations(
      readFileSync(file, "utf8"),
      relative(repositoryRoot, file),
      routes,
    ),
  );
  if (violations.length > 0) {
    throw new HardcodedRouteError(
      `Tests hardcode documentation routes that no longer exist:\n${violations.join("\n")}`,
    );
  }
}
