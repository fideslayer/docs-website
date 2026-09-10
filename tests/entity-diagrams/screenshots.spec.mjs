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

test("docs /concepts/dynamic-state-resolution keeps every diagram label readable on mobile", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Mobile-specific layout check");

  await page.goto("/concepts/dynamic-state-resolution/", {
    waitUntil: "networkidle",
  });

  const nodes = await page.locator("pre.mermaid svg g.node").evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();

      return {
        label: node.textContent?.trim(),
        height: box.height,
        centerX: box.x + box.width / 2,
        centerY: box.y + box.height / 2,
      };
    }),
  );

  expect(nodes.map(({ label }) => label)).toEqual([
    "Execution context",
    "Dynamic State Resolution",
    "State",
    "Test",
    "Report",
  ]);
  expect(nodes.every(({ height }) => height >= 24)).toBe(true);
  expect(nodes.every(({ centerX }) => Math.abs(centerX - nodes[0].centerX) < 2)).toBe(
    true,
  );
  expect(nodes.every(({ centerY }, index) => index === 0 || centerY > nodes[index - 1].centerY)).toBe(true);
});
