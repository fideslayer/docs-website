export const pages = [
  "/",
  "/quickstart/",
  "/create-a-flow/",
  "/manage-a-system/",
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

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
