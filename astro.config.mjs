// @ts-check
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://docs.fideslayer.com",
  integrations: [
    mermaid({ enableLog: false }),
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
      // The Small mark: the header logo is 32 px, where the regular mark's thin stroke fades.
      logo: {
        replacesTitle: true,
        light: "./assets/logos/fideslayer-mark-small.svg",
        dark: "./assets/logos/fideslayer-mark-small-reversed.svg",
      },

      sidebar: [
        {
          label: "Start here",
          items: [
            { label: "Introduction", slug: "index" },
            { label: "Quickstart", slug: "quickstart" },
            { label: "Create and edit a Flow", slug: "create-a-flow" },
            { label: "Run a saved Flow", slug: "run-a-saved-flow" },
            { label: "Gate pull requests", slug: "gate-pull-requests" },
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
