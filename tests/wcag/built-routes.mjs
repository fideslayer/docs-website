import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const nonRouteDirectories = new Set(["_astro", "pagefind"]);

// Enumerates the routes Astro actually emitted, so the audit can prove it
// covers all of them rather than only the ones somebody remembered to list.
// Redirect stubs (meta refresh) are not content pages, so they are skipped.
export function builtRoutes(directory = "dist", prefix = "/") {
  if (!existsSync(directory)) {
    throw new Error(
      `No build output found in "${directory}". Run "pnpm run build" before the browser tests.`,
    );
  }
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

// The browser tests each audit one documentation page. Derive it from the
// built output at run time so no spec pins a path a docs move can retire.
// Throws descriptive errors instead of surfacing a raw ENOENT (missing
// dist/) or handing back undefined (a build with no pages to audit).
//
// Selection is shallowest-first (fewest path segments), alphabetical among
// equals. The docs split only ever nests pages deeper, so an added subpage
// cannot change the pick and invalidate the visual baseline the way an
// alphabetical-first choice would when a new page sorts earlier.
export function pickAuditRoute(directory = "dist") {
  const routes = builtRoutes(directory).filter((route) => route !== "/");
  if (routes.length === 0) {
    throw new Error(
      `The build in "${directory}" emitted no documentation route besides the site home, so there is no page for the browser tests to audit.`,
    );
  }
  const depth = (route) => route.split("/").filter(Boolean).length;
  return routes.toSorted(
    (a, b) => depth(a) - depth(b) || a.localeCompare(b),
  )[0];
}
