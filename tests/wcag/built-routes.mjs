import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const nonRouteDirectories = new Set(["_astro", "pagefind"]);

// A redirect stub is a meta refresh page with no content, so it is not a route to audit.
function isRedirectStub(file) {
  return readFileSync(file, "utf8").includes('http-equiv="refresh"');
}

// Enumerates the routes Astro actually emitted, so the audit can prove it
// covers all of them rather than only the ones somebody remembered to list.
export function builtRoutes(directory = "dist", prefix = "/") {
  const routes = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (
      entry.isFile() &&
      entry.name === "index.html" &&
      !isRedirectStub(join(directory, entry.name))
    ) {
      routes.push(prefix);
    } else if (entry.isDirectory() && !nonRouteDirectories.has(entry.name)) {
      routes.push(
        ...builtRoutes(join(directory, entry.name), `${prefix}${entry.name}/`),
      );
    }
  }
  return routes;
}
