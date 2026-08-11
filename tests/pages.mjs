export const pages = [
  "/",
  "/quickstart/",
  "/concepts/",
  "/api-reference/",
  "/connect-your-agent/",
  "/mcp/",
];

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
