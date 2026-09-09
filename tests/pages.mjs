export const pages = [
  "/",
  "/quickstart/",
  "/run-a-saved-flow/",
  "/concepts/",
  "/flow-composition/",
  "/handbook/",
  "/api-reference/",
  "/connect-your-agent/",
  "/connect-your-agent-for-developers/",
  "/mcp/",
  "/mcp-account-access/",
  "/review-run-report-evidence/",
];

export const wcagPages = pages.flatMap((path) => [
  path,
  `/he${path === "/" ? "/" : path}`,
]);

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
