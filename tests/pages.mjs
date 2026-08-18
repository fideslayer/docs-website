const documentPaths = [
  "/",
  "/quickstart/",
  "/concepts/",
  "/api-reference/",
  "/connect-your-agent/",
  "/connect-your-agent-for-developers/",
  "/mcp/",
];

// The Hebrew locale renders right-to-left, so it is audited alongside the
// default locale rather than assumed to inherit its result.
const hebrewPaths = documentPaths.map((path) => `/he${path}`);

export const pages = [...documentPaths, ...hebrewPaths];

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
