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
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/fideslayer",
        },
      ],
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
            { label: "MCP surfaces", slug: "mcp" },
          ],
        },
      ],
      customCss: ["./src/styles/custom.css"],
    }),
  ],
});
