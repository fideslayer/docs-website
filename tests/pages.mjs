const documentationPages = [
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

// Every locale configured in astro.config.mjs. The `he` locale renders with
// dir="rtl", so it needs its own audit rather than inheriting the root result.
const localePrefixes = ["", "/he"];

export const pages = localePrefixes.flatMap((prefix) =>
  documentationPages.map((path) => `${prefix}${path}`),
);

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
