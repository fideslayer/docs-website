import { expect, test } from "@playwright/test";
import { pageSlug, pages } from "./pages.mjs";

for (const path of pages) {
  test(`docs ${path} matches its visual baseline`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page).toHaveScreenshot(`${pageSlug(path)}.png`, {
      animations: "disabled",
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });
}
