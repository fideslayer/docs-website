import { expect, test } from "@playwright/test";

test("DSR diagram is accessible and responsive", async ({ page }, testInfo) => {
  await page.goto("/concepts/dynamic-state-resolution/", {
    waitUntil: "networkidle",
  });

  const diagram = page.locator("pre.mermaid svg");
  await expect(diagram).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagram.locator("title")).toHaveText(
    "Dynamic State Resolution identifies State",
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

test("System scope diagram keeps definition and runtime boundaries explicit", async ({
  page,
}, testInfo) => {
  await page.goto("/concepts/", { waitUntil: "networkidle" });

  const diagram = page.locator("pre.mermaid svg");
  await expect(diagram).toHaveCount(1);
  await expect(diagram).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagram.locator("title")).toHaveText(
    "A System scope contains Flows that connect to Tests, with Runs and a Run suite outside the boundary",
  );
  await expect(diagram.locator("g.cluster")).toHaveCount(1);
  await expect(diagram.locator("g.cluster")).toContainText("System");
  await expect(diagram.locator("g.node", { hasText: /^Flow [ABC]$/ })).toHaveCount(3);
  await expect(
    diagram.locator("g.node", { hasText: /^(Run suite|Run 1|Run 2)$/ }),
  ).toHaveCount(3);

  const edgeLabels = await diagram
    .locator("g.edgeLabel")
    .evaluateAll((labels) => labels.map((label) => label.textContent?.trim()));
  expect(edgeLabels.filter((label) => label === "coordinates")).toHaveLength(2);
  expect(edgeLabels.filter((label) => label === "executes")).toHaveLength(2);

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
