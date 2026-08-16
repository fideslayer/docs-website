import { expect, test } from "@playwright/test";
/**
 * Regression guard for the `scrollable-region-focusable` failure that Starlight's
 * `table { display: block; overflow: auto }` reintroduces whenever a table
 * overflows. Only reproducible below the desktop breakpoint, so it is pinned at
 * the narrow viewport where the table actually scrolls.
 */
test.describe("scrollable tables stay keyboard reachable", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of ["/concepts/", "/he/concepts/"]) {
    test(`docs ${path} exposes overflowing tables to the keyboard`, async ({
      page,
    }) => {
      await page.goto(path, { waitUntil: "networkidle" });

      const wrappers = page.locator(".table-scroll");
      await expect(wrappers).toHaveCount(1);

      const wrapper = wrappers.first();
      await expect(wrapper).toHaveAttribute("tabindex", "0");
      await expect(wrapper).toHaveAttribute("role", "region");
      await expect(wrapper).toHaveAttribute("aria-label", /\S/);

      const geometry = await wrapper.evaluate((element) => {
        const table = element.querySelector("table");
        return {
          wrapperScrolls: element.scrollWidth > element.clientWidth,
          wrapperOverflowX: getComputedStyle(element).overflowX,
          tableDisplay: getComputedStyle(table).display,
          tableScrolls: table.scrollWidth > table.clientWidth,
        };
      });

      // The wrapper owns the overflow; the table keeps native table semantics.
      expect(geometry.wrapperScrolls).toBe(true);
      expect(geometry.wrapperOverflowX).toBe("auto");
      expect(geometry.tableDisplay).toBe("table");
      expect(geometry.tableScrolls).toBe(false);

      // The region is reachable by keyboard and can actually be scrolled.
      await wrapper.focus();
      await expect(wrapper).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => wrapper.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
    });
  }
});
