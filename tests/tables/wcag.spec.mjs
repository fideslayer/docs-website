import { expect, test } from "@playwright/test";
/**
 * Regression guard for the `scrollable-region-focusable` failure that Starlight's
 * `table { display: block; overflow: auto }` reintroduces whenever a table
 * overflows. Only reproducible below the desktop breakpoint, so it is pinned at
 * the narrow viewport where the table actually scrolls.
 */
test.describe("scrollable tables stay keyboard reachable", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of ["/gate-pull-requests/", "/he/gate-pull-requests/"]) {
    test(`docs ${path} exposes scrollable tables to the keyboard`, async ({
      page,
    }) => {
      await page.goto(path, { waitUntil: "networkidle" });

      const wrappers = await page
        .locator(".table-scroll")
        .evaluateAll((elements) =>
          elements.map((element) => ({
            tabIndex: element.getAttribute("tabindex"),
            role: element.getAttribute("role"),
            label: element.getAttribute("aria-label"),
            // The wrapper owns the overflow; the table keeps native table semantics.
            overflowX: getComputedStyle(element).overflowX,
            tableDisplay: getComputedStyle(element.querySelector("table"))
              .display,
          })),
        );
      expect(wrappers.length).toBeGreaterThan(0);

      for (const wrapper of wrappers) {
        expect(wrapper.tabIndex).toBe("0");
        expect(wrapper.role).toBe("region");
        expect(wrapper.label).toMatch(/\S/);
        expect(wrapper.overflowX).toBe("auto");
        expect(wrapper.tableDisplay).toBe("table");
      }

      // The first region is reachable by keyboard.
      const firstWrapper = page.locator(".table-scroll").first();
      await firstWrapper.focus();
      await expect(firstWrapper).toBeFocused();
    });
  }
});
