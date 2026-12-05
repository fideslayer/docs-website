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
    "A Report instantiates a template for a Test in a Run",
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("docs /concepts/dynamic-state-resolution keeps its diagram accessible and responsive", async ({
  page,
}, testInfo) => {
  await page.goto("/concepts/dynamic-state-resolution/", {
    waitUntil: "networkidle",
  });

  const diagram = page.locator("pre.mermaid svg");
  await expect(diagram).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagram.locator("title")).toHaveText(
    "Dynamic State Resolution separates flexible setup from required behavior",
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
