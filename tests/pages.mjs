export const pages = [
  "/",
  "/quickstart/",
  "/concepts/",
  "/api-reference/",
  "/mcp/",
];

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
