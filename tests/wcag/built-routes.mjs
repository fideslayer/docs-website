import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const nonRouteDirectories = new Set(["_astro", "pagefind"]);

// Enumerates the routes Astro actually emitted, so the audit can prove it
// covers all of them rather than only the ones somebody remembered to list.
// Redirect stubs (meta refresh) are not content pages, so they are skipped.
export function builtRoutes(directory = "dist", prefix = "/") {
  const routes = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === "index.html") {
      const html = readFileSync(join(directory, entry.name), "utf8");
      if (!html.includes('http-equiv="refresh"')) routes.push(prefix);
    } else if (entry.isDirectory() && !nonRouteDirectories.has(entry.name)) {
      routes.push(
        ...builtRoutes(join(directory, entry.name), `${prefix}${entry.name}/`),
      );
    }
  }
  return routes;
}
