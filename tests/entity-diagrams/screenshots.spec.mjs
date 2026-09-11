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

  const clusterBox = await diagram.locator("g.cluster").boundingBox();
  const flowNodes = diagram.locator("g.node", { hasText: /^Flow [ABC]$/ });
  await expect(flowNodes).toHaveCount(3);
  const flowBoxes = await flowNodes.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  );
  for (const box of flowBoxes) {
    expect(box.x).toBeGreaterThanOrEqual(clusterBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(clusterBox.x + clusterBox.width);
  }

  await expect(diagram.locator("g.node", { hasText: /^Test$/ })).toHaveCount(6);
  const runtimeNodes = diagram.locator("g.node", {
    hasText: /^(Run suite|Run 1|Run 2)$/,
  });
  await expect(runtimeNodes).toHaveCount(3);
  const runtimeBoxes = await runtimeNodes.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  );
  for (const box of runtimeBoxes) {
    const outsideHorizontally =
      box.x + box.width < clusterBox.x || box.x > clusterBox.x + clusterBox.width;
    const outsideVertically =
      box.y + box.height < clusterBox.y || box.y > clusterBox.y + clusterBox.height;
    expect(outsideHorizontally || outsideVertically).toBe(true);
  }

  const links = await diagram.locator("path.flowchart-link").evaluateAll((paths) =>
    paths.map((path) => path.id.replace(/^.*-L_/, "").replace(/_0$/, "")),
  );
  expect(links.filter((link) => /^flow[A-C]_test/.test(link))).toEqual([
    "flowA_testA1",
    "flowA_testA2",
    "flowB_testB1",
    "flowC_testC1",
    "flowC_testC2",
    "flowC_testC3",
  ]);
  expect(links.filter((link) => /^runSuite_run/.test(link))).toEqual([
    "runSuite_run1",
    "runSuite_run2",
  ]);
  expect(links.filter((link) => /^run[12]_flow/.test(link))).toEqual([
    "run1_flowA",
    "run2_flowB",
  ]);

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
