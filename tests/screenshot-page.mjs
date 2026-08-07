import { expect, test } from "@playwright/test";

export function defineScreenshotTest(path) {
  test(`docs ${path} matches its visual baseline`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page).toHaveScreenshot(`${test.info().project.name}.png`, {
      animations: "disabled",
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });
}
