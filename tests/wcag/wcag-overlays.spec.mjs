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
  /* Starlight 0.43 opens the menu with a native popover, so the browser exposes
     the expanded state on the button itself. */
  const toggle = page.getByRole("button", { name: "Menu" });
  const sidebar = page.locator("#starlight__sidebar");
  await expect(sidebar).not.toBeVisible();
  await toggle.click();
  await expect(sidebar).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(sidebar).not.toBeVisible();
  await expect(toggle).toBeFocused();
});
