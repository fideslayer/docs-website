// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://docs.fideslayer.com",
  integrations: [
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
              label: "For developers",
              slug: "connect-your-agent-for-developers",
            },
            { label: "Connect with MCP", slug: "mcp" },
          ],
        },
      ],
      components: {
        MobileMenuToggle: "./src/components/MobileMenuToggle.astro",
      },
      customCss: ["./src/styles/custom.css"],
    }),
  ],
});
