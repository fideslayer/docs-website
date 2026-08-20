const routes = [
  "/",
  "/quickstart/",
  "/concepts/",
  "/flow-composition/",
  "/handbook/",
  "/api-reference/",
  "/connect-your-agent/",
  "/connect-your-agent-for-developers/",
  "/mcp/",
];

// The `he` locale is right-to-left, so it renders a different layout from the
// root locale and needs its own accessibility coverage.
const localePrefixes = ["", "/he"];

export const pages = localePrefixes.flatMap((prefix) =>
  routes.map((route) => `${prefix}${route}`),
);

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
