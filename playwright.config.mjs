import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  snapshotPathTemplate: "{testDir}/../src/content/docs/{testFileBaseName}.screenshots/{projectName}{ext}",
  use: {
    baseURL: "http://127.0.0.1:4321",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "wcag-desktop",
      use: { viewport: { width: 1440, height: 1000 } },
    },
    {
      name: "wcag-mobile",
      use: { viewport: { width: 390, height: 844 }, isMobile: true },
    },
    {
      name: "desktop",
      testMatch: "**/screenshots/*.mjs",
      use: { viewport: { width: 1440, height: 1000 } },
    },
    {
      name: "mobile",
      testMatch: "**/screenshots/*.mjs",
      use: { viewport: { width: 390, height: 844 }, isMobile: true },
    },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4321",
    url: "http://127.0.0.1:4321",
    reuseExistingServer: !process.env.CI,
  },
});
