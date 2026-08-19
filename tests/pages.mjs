export const pages = [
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

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
