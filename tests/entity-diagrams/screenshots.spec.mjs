import { expect, test } from "@playwright/test";

test("docs /concepts/ renders accessible, responsive entity diagrams", async ({
  page,
}) => {
  await page.goto("/concepts/", { waitUntil: "networkidle" });

  const diagrams = page.locator("pre.mermaid svg");
  await expect(diagrams).toHaveCount(2);
  await expect(diagrams.nth(0)).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagrams.nth(0).locator("title")).toHaveText(
    "State changes through an Action",
  );
  await expect(diagrams.nth(1)).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagrams.nth(1).locator("title")).toHaveText(
    "A Test returns a Report",
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});
