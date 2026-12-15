import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/* Dynamic states: axe only ever saw the freshly loaded document, so the two
   overlays a keyboard or screen reader user actually has to get through were
   never audited. */

test("search dialog has no WCAG A/AA violations when open", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const trigger = page.locator("button[data-open-modal]");
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
});

test("mobile navigation has no WCAG A/AA violations when open", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "wcag-mobile",
    "The menu button is only rendered below the desktop breakpoint.",
  );
  await page.goto("/quickstart/", { waitUntil: "networkidle" });
  const toggle = page.locator('button[aria-label="Menu"]');
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  /* SC 4.1.2: the expanded state has to be exposed on the button itself, not
     only on the `<starlight-menu-button>` host element that wraps it. */
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});
