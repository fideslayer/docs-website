import { expect, test } from "@playwright/test";

test("docs /concepts/ renders accessible, responsive entity diagrams", async ({
  page,
}) => {
  await page.goto("/concepts/", { waitUntil: "networkidle" });

  const diagrams = page.locator("pre.mermaid svg");
  await expect(diagrams).toHaveCount(3);
  await expect(diagrams.nth(0)).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagrams.nth(0).locator("title")).toHaveText(
    "State changes through an Action",
  );
  await expect(diagrams.nth(1)).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagrams.nth(1).locator("title")).toHaveText(
    "A Report instantiates a template for a Test in a Run",
  );
  await expect(diagrams.nth(2)).toHaveAttribute("aria-labelledby", /.+/);
  await expect(diagrams.nth(2).locator("title")).toHaveText(
    "A System scope contains Flow and Test groups, with Flow executions outside the boundary",
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("docs /concepts/ keeps System definition and runtime boundaries explicit", async ({
  page,
}, testInfo) => {
  await page.goto("/concepts/", { waitUntil: "networkidle" });

  const diagram = page.locator("pre.mermaid svg").nth(2);
  await expect(diagram.locator("g.cluster")).toHaveCount(1);
  await expect(diagram.locator("g.cluster")).toContainText("System");
  await expect(
    diagram.locator("g.node", { hasText: /^Flow [ABC]$/ }),
  ).toHaveCount(3);
  const systemNodes = diagram.locator("g.node", {
    hasText: /^(Flow [ABC]|Test)$/,
  });
  await expect(systemNodes).toHaveCount(9);
  const runtimeNodes = diagram.locator("g.node", {
    hasText: /^(Run suite|Run 1\s*Flow A execution|Run 2\s*Flow B execution)$/,
  });
  await expect(runtimeNodes).toHaveCount(3);

  const clusterBox = await diagram.locator("g.cluster").boundingBox();
  const systemBoxes = await systemNodes.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  );
  for (const box of systemBoxes) {
    expect(box.x).toBeGreaterThanOrEqual(clusterBox.x);
    expect(box.y).toBeGreaterThanOrEqual(clusterBox.y);
    expect(box.x + box.width).toBeLessThanOrEqual(clusterBox.x + clusterBox.width);
    expect(box.y + box.height).toBeLessThanOrEqual(clusterBox.y + clusterBox.height);
  }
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
  expect(links.filter((link) => /^flow[A-C]_test/.test(link))).toHaveLength(6);
  expect(links.filter((link) => /^runSuite_run/.test(link))).toHaveLength(2);
  expect(links.filter((link) => /^flow[AB]_run/.test(link))).toHaveLength(2);
  await expect(diagram).toContainText("is executed as");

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
