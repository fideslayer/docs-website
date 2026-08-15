import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { pages } from "./pages.mjs";

const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// Audit every built locale: the root (English) pages plus the /he RTL locale.
const auditedPages = pages.flatMap((path) => [path, `/he${path}`]);

for (const path of auditedPages) {
  test(`docs ${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
    expect(results.violations).toEqual([]);
  });

  test(`docs ${path} keeps keyboard focus visible`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    let focusedControls = 0;
    await page.evaluate(() => document.activeElement?.blur());

    for (let index = 0; index < 16; index += 1) {
      await page.keyboard.press("Tab");
      const control = await page.evaluate(() => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement) || element === document.body)
          return null;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          visible:
            rect.width > 0 &&
            rect.height > 0 &&
            style.visibility !== "hidden" &&
            style.display !== "none",
          inViewport: rect.bottom >= 0 && rect.top <= window.innerHeight,
        };
      });
      if (control) {
        expect(control.visible).toBe(true);
        expect(control.inViewport).toBe(true);
        focusedControls += 1;
      }
    }

    expect(focusedControls).toBeGreaterThan(2);
  });
}
