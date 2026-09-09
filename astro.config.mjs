// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://docs.fideslayer.com",
  integrations: [
    starlight({
      title: "FidesLayer Documentation",
      description: "Evidence-driven validation for production systems.",
      defaultLocale: "root",
      locales: {
        root: {
          label: "English",
          lang: "en",
        },
        he: {
          label: "עברית",
          lang: "he",
          dir: "rtl",
        },
      },
      logo: {
        replacesTitle: true,
        src: "./src/assets/fideslayer-mark.svg",
      },

      sidebar: [
        {
          label: "Start here",
          items: [
            { label: "Introduction", slug: "index" },
            { label: "Quickstart", slug: "quickstart" },
            { label: "Create and edit a Flow", slug: "create-a-flow" },
            { label: "Run a saved Flow", slug: "run-a-saved-flow" },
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
      ],
      customCss: ["./src/styles/custom.css"],
    }),
  ],
});
