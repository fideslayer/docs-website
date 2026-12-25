import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { pickAuditRoute } from "./built-routes.mjs";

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
  /* Pick a built page at run time through the shared picker: hardcoding a
     route would tie this test to a page that only exists once other doc
     reorganizations merge, and a second copy of the selection logic could
     drift from the sidebar test's. The site home is a custom landing page;
     every other built route renders the Starlight docs layout with the
     mobile menu button. */
  const route = pickAuditRoute();
  await page.goto(route, { waitUntil: "networkidle" });
  const toggle = page.locator("button.sl-menu-button");
  const menu = page.locator("#starlight__sidebar");
  await expect(menu).toBeHidden();
  await toggle.click();
  /* SC 4.1.2: Starlight 0.43 opens the menu as a popover that the button
     controls, so the browser exposes the expanded state itself. */
  await expect(menu).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
});
