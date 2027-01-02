// @ts-check
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import starlight from "@astrojs/starlight";

const site = "https://docs.fideslayer.com";
const description = "Evidence-driven validation for production systems.";

export default defineConfig({
  site,
  // Starlight 0.43 defaults to attribute scoping; keep the previous strategy so
  // the existing component styles keep their specificity.
  scopedStyleStrategy: "where",
  // Old root URLs of pages that moved into assistant/ (issue #319).
  redirects: {
    "/review-assistant-proposed-changes":
      "/assistant/review-assistant-proposed-changes",
    "/start-a-new-assistant-conversation":
      "/assistant/start-a-new-assistant-conversation",
    "/use-the-dynamic-dashboard": "/assistant/use-the-dynamic-dashboard",
  },
  integrations: [
    mermaid({ enableLog: false }),
    starlight({
      title: "FidesLayer Documentation",
      description,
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
        {
          tag: "script",
          attrs: { type: "application/ld+json" },
          content: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "FidesLayer",
            url: "https://fideslayer.com",
            logo: `${site}/icons/fideslayer-apple-touch-icon-180x180.png`,
            description,
          }),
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
            { label: "Quickstart", slug: "quickstart" },
            { label: "Create a workspace", slug: "create-a-workspace" },
            {
              label: "Prepare a System for validation",
              slug: "prepare-a-system-for-validation",
            },
            {
              label: "Set up your organization",
              slug: "set-up-your-organization",
            },
            {
              label: "Start a new assistant conversation",
              slug: "assistant/start-a-new-assistant-conversation",
            },
            {
              label: "Use the Dynamic dashboard",
              slug: "assistant/use-the-dynamic-dashboard",
            },
            { label: "Create and edit a Flow", slug: "create-a-flow" },
            {
              label: "Create and manage Reports",
              slug: "create-and-manage-reports",
            },
            { label: "Find Reports", slug: "find-reports" },
            { label: "Manage a System", slug: "manage-a-system" },
            { label: "Run a saved Flow", slug: "run-a-saved-flow" },
            { label: "Gate pull requests", slug: "gate-pull-requests" },
            {
              label: "Review assistant-proposed changes",
              slug: "assistant/review-assistant-proposed-changes",
            },
            {
              label: "Review a Run report and evidence",
              slug: "review-run-report-evidence",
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
            { label: "Compose Flows", slug: "flow-composition" },
            { label: "Project handbooks", slug: "handbook" },
          ],
        },
        {
          label: "Integrations",
          items: [
            { label: "API reference", slug: "api-reference" },
            { label: "Connect your agent", slug: "connect-your-agent" },
            {
              label: "Connect the FidesLayer MCP",
              slug: "mcp-account-access",
            },
            { label: "Manage token access", slug: "manage-token-access" },
            {
              label: "For developers",
              slug: "connect-your-agent-for-developers",
            },
            { label: "Connect with MCP", slug: "mcp" },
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
