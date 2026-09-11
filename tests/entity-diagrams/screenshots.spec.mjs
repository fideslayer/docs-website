import { expect, test } from "@playwright/test";

test("DSR diagram is accessible and responsive", async ({ page }, testInfo) => {
  await page.goto("/concepts/dynamic-state-resolution/", {
    waitUntil: "networkidle",
  });

  const diagram = page.locator("pre.mermaid svg");
  await expect(diagram).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagram.locator("title")).toHaveText(
    "A DSR request asks an agent to reach a requested State",
  );

  if (testInfo.project.name === "mobile") {
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
  }
});
