import { expect, test } from "@playwright/test";

// The sidebar has its own dedicated screenshot coverage (tests/sidebar/screenshots.spec.mjs),
// so page-wide baselines mask it to avoid churning on sidebar-only changes.
export const sidebarSelector = "#starlight__sidebar";

export function defineScreenshotTest(path) {
  test(`docs ${path} matches its visual baseline`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    // On mobile the sidebar is off-canvas but still has dimensions, so masking it
    // there would blot out real page content instead of hiding the sidebar.
    const isMobile = test.info().project.use?.isMobile ?? false;
    await expect(page).toHaveScreenshot(`${test.info().project.name}.png`, {
      animations: "disabled",
      fullPage: true,
      maxDiffPixelRatio: 0.01,
      mask: isMobile ? [] : [page.locator(sidebarSelector)],
    });
  });
}
