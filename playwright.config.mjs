import { defineConfig } from "@playwright/test";
import {
  DESKTOP,
  MOBILE,
  SCREENSHOT_DIRECTORY,
} from "./tests/screenshot-layout.mjs";

const environment = process.env;
const previewPort = environment.PLAYWRIGHT_PORT || "4321";
const previewUrl = `http://127.0.0.1:${previewPort}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  // Fewer local workers and longer timeouts keep runs green on a busy host; CI keeps its default.
  workers: environment.CI ? undefined : 4,
  timeout: 60000,
  expect: { timeout: 30000 },
  forbidOnly: Boolean(environment.CI),
  retries: environment.CI ? 2 : 0,
  reporter: environment.CI ? "github" : "list",
  snapshotPathTemplate: `{testDir}/../src/content/docs/{testFileDir}/${SCREENSHOT_DIRECTORY}/{projectName}{ext}`,
  use: {
    baseURL: previewUrl,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "wcag-desktop",
      testMatch: "**/wcag*.spec.mjs",
      use: { viewport: { width: 1440, height: 1000 } },
    },
    {
      name: "wcag-mobile",
      testMatch: "**/wcag*.spec.mjs",
      use: { viewport: { width: 390, height: 844 }, isMobile: true },
    },
    {
      name: DESKTOP,
      testMatch: "**/*/screenshots.spec.mjs",
      use: { viewport: { width: 1440, height: 1000 } },
    },
    {
      name: MOBILE,
      testMatch: "**/*/screenshots.spec.mjs",
      use: { viewport: { width: 390, height: 844 }, isMobile: true },
    },
  ],
  webServer: {
    // Keep astro in the foreground under AI agents, where it would daemonize and exit 0.
    command: `astro preview --host 127.0.0.1 --port ${previewPort}`,
    env: { ...environment, ASTRO_PREVIEW_BACKGROUND: "0" },
    url: previewUrl,
    // Startup can exceed the 60s default on a heavily loaded host.
    timeout: 180000,
    // Reusing an arbitrary local server can validate stale or unrelated docs.
    // Opt in only when the caller knows that server was built from this checkout.
    reuseExistingServer:
      environment.PLAYWRIGHT_REUSE_EXISTING_SERVER === "true",
  },
});
