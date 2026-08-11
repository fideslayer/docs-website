export const pages = [
  "/",
  "/quickstart/",
  "/concepts/",
  "/api-reference/",
  "/connect-your-agent/",
  "/connect-your-agent-for-developers/",
  "/mcp/",
];

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
