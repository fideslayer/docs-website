import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { builtRoutes } from "./built-routes.mjs";
import { pages } from "./pages.mjs";

const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/* Guards against a new route shipping without an audit: the page list is hand
   maintained, so a page added to the sidebar (or a locale added to
   astro.config.mjs) would otherwise be published entirely unaudited. */
test("every built route is covered by the WCAG audit", () => {
  const uncovered = builtRoutes().filter((route) => !pages.includes(route));
  expect(uncovered).toEqual([]);
});

for (const path of pages) {
  test(`docs ${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
    expect(results.violations).toEqual([]);
  });

  /* SC 3.1.1 is invisible to axe, which only checks that `lang` is a
     well-formed tag and not that it matches the language actually written.
     Every page in this site is authored in English. */
  test(`docs ${path} declares the language it is written in`, async ({
    page,
  }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const document_ = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
    }));
    expect(document_.lang).toMatch(/^en\b/);
    expect(document_.dir).toBe("ltr");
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
