// @ts-check
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://docs.fideslayer.com",
  // Old page URLs from before the src/content/docs subfolder split (#319).
  redirects: {
    "/quickstart": "/getting-started/quickstart/",
    "/create-a-workspace": "/getting-started/create-a-workspace/",
    "/prepare-a-system-for-validation":
      "/getting-started/prepare-a-system-for-validation/",
    "/set-up-your-organization": "/getting-started/set-up-your-organization/",
    "/start-a-new-assistant-conversation":
      "/assistant/start-a-new-assistant-conversation/",
    "/use-the-dynamic-dashboard": "/assistant/use-the-dynamic-dashboard/",
    "/review-assistant-proposed-changes":
      "/assistant/review-assistant-proposed-changes/",
    "/manage-a-system": "/systems-and-flows/manage-a-system/",
    "/create-a-flow": "/systems-and-flows/create-a-flow/",
    "/flow-composition": "/systems-and-flows/flow-composition/",
    "/handbook": "/systems-and-flows/handbook/",
    "/run-a-saved-flow": "/runs-and-reports/run-a-saved-flow/",
    "/gate-pull-requests": "/runs-and-reports/gate-pull-requests/",
    "/create-and-manage-reports":
      "/runs-and-reports/create-and-manage-reports/",
    "/find-reports": "/runs-and-reports/find-reports/",
    "/review-run-report-evidence":
      "/runs-and-reports/review-run-report-evidence/",
    "/api-reference": "/integrations/api-reference/",
    "/connect-your-agent": "/integrations/connect-your-agent/",
    "/connect-your-agent-for-developers":
      "/integrations/connect-your-agent-for-developers/",
    "/mcp": "/integrations/mcp/",
    "/mcp-account-access": "/integrations/mcp-account-access/",
    "/manage-token-access": "/integrations/manage-token-access/",
  },
  // Starlight 0.43 defaults to attribute scoping; keep the previous strategy so
  // the existing component styles keep their specificity.
  scopedStyleStrategy: "where",
  integrations: [
    mermaid({ enableLog: false }),
    starlight({
      title: "FidesLayer Documentation",
      description: "Evidence-driven validation for production systems.",
      // Only locales with translated content belong here. A locale declared
      // without translations still builds a full page tree whose <html lang>
      // contradicts its English body text, which fails WCAG 2.2 SC 3.1.1
      // (Language of Page, Level A). Re-add `he` together with
      // `src/content/docs/he/`.
      defaultLocale: "root",
      locales: {
        root: {
          label: "English",
          lang: "en",
        },
      },
      favicon: "/icons/fideslayer-favicon.svg",
      head: [
        {
          tag: "link",
          attrs: {
            rel: "icon",
            href: "/icons/fideslayer-favicon.ico",
            sizes: "32x32",
          },
        },
        {
          tag: "link",
          attrs: {
            rel: "apple-touch-icon",
            href: "/icons/fideslayer-apple-touch-icon-180x180.png",
          },
        },
      ],
      components: {
        Header: "./src/components/Header.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
        PageTitle: "./src/components/PageTitle.astro",
      },
      tableOfContents: false,
      expressiveCode: {
        styleOverrides: {
          borderRadius: "0",
          borderColor: "var(--fl-color-rule)",
          codeBackground: "var(--fl-color-paper)",
          codeFontFamily: "var(--sl-font-mono)",
          codeFontSize: "var(--fl-typography-font-size-body-md)",
          codeLineHeight: "var(--fl-layout-space-1-375)",
          codePaddingBlock: "var(--fl-layout-space-4)",
          codePaddingInline: "var(--fl-layout-space-4)",
          frames: {
            shadowColor: "transparent",
            editorTabBarBackground: "var(--fl-color-paper)",
            editorActiveTabBackground: "var(--fl-color-paper)",
            terminalTitlebarBackground: "var(--fl-color-paper)",
          },
        },
      },

      sidebar: [
        {
          label: "Start here",
          items: [
            { label: "Introduction", slug: "index" },
            { label: "Quickstart", slug: "getting-started/quickstart" },
            {
              label: "Create a workspace",
              slug: "getting-started/create-a-workspace",
            },
            {
              label: "Prepare a System for validation",
              slug: "getting-started/prepare-a-system-for-validation",
            },
            {
              label: "Set up your organization",
              slug: "getting-started/set-up-your-organization",
            },
            {
              label: "Start a new assistant conversation",
              slug: "assistant/start-a-new-assistant-conversation",
            },
            {
              label: "Use the Dynamic dashboard",
              slug: "assistant/use-the-dynamic-dashboard",
            },
            {
              label: "Create and edit a Flow",
              slug: "systems-and-flows/create-a-flow",
            },
            {
              label: "Create and manage Reports",
              slug: "runs-and-reports/create-and-manage-reports",
            },
            { label: "Find Reports", slug: "runs-and-reports/find-reports" },
            {
              label: "Manage a System",
              slug: "systems-and-flows/manage-a-system",
            },
            {
              label: "Run a saved Flow",
              slug: "runs-and-reports/run-a-saved-flow",
            },
            {
              label: "Gate pull requests",
              slug: "runs-and-reports/gate-pull-requests",
            },
            {
              label: "Review assistant-proposed changes",
              slug: "assistant/review-assistant-proposed-changes",
            },
            {
              label: "Review a Run report and evidence",
              slug: "runs-and-reports/review-run-report-evidence",
            },
          ],
        },
        {
          label: "Concepts",
          items: [
            { label: "Product concepts", slug: "concepts" },
            {
              label: "Core entities",
              items: [
                { label: "System", slug: "concepts/system" },
                { label: "Flow", slug: "concepts/flow" },
                { label: "State", slug: "concepts/state" },
                { label: "Action", slug: "concepts/action" },
                { label: "Test", slug: "concepts/test" },
                { label: "Report", slug: "concepts/report" },
                {
                  label: "Dynamic State Resolution",
                  slug: "concepts/dynamic-state-resolution",
                },
              ],
            },
            {
              label: "Runtime components",
              items: [
                { label: "Run", slug: "concepts/run" },
                { label: "Run suite", slug: "concepts/run-suite" },
                {
                  label: "Evidence Bundle",
                  slug: "concepts/evidence-bundle",
                },
              ],
            },
            {
              label: "Compose Flows",
              slug: "systems-and-flows/flow-composition",
            },
            { label: "Project handbooks", slug: "systems-and-flows/handbook" },
          ],
        },
        {
          label: "Integrations",
          items: [
            { label: "API reference", slug: "integrations/api-reference" },
            {
              label: "Connect your agent",
              slug: "integrations/connect-your-agent",
            },
            {
              label: "Connect the FidesLayer MCP",
              slug: "integrations/mcp-account-access",
            },
            {
              label: "Manage token access",
              slug: "integrations/manage-token-access",
            },
            {
              label: "For developers",
              slug: "integrations/connect-your-agent-for-developers",
            },
            { label: "Connect with MCP", slug: "integrations/mcp" },
          ],
        },
        {
          label: "Deployment",
          items: [
            {
              label: "Self-hosted registry (hybrid deployment)",
              slug: "deployment/self-hosted-registry",
            },
          ],
        },
      ],
      customCss: ["./src/styles/custom.css"],
    }),
  ],
});
