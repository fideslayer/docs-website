export const pages = [
  "/",
  "/quickstart/",
  "/concepts/",
  "/api-reference/",
  "/connect-your-agent/",
  "/connect-your-agent-for-developers/",
  "/mcp/",
];

/**
 * The Hebrew locale renders the same routes right-to-left. It is audited for
 * accessibility but intentionally excluded from screenshot baselines.
 */
export const localizedPages = pages.map((path) => `/he${path}`);

export const auditedPages = [...pages, ...localizedPages];

export function pageSlug(path) {
  return path === "/" ? "index" : path.replaceAll("/", "");
}
