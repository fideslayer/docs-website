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
}) => {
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

  // These geometry checks rely on the dagre layout that Mermaid uses: they
  // assert containment, not exact positions.
  const clusterBox = await diagram.locator("g.cluster").boundingBox();
  expect(clusterBox).not.toBeNull();
  const clusterRight = clusterBox.x + clusterBox.width;
  const clusterBottom = clusterBox.y + clusterBox.height;
  const systemBoxes = await systemNodes.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  );
  for (const box of systemBoxes) {
    expect(box.x).toBeGreaterThanOrEqual(clusterBox.x);
    expect(box.y).toBeGreaterThanOrEqual(clusterBox.y);
    expect(box.x + box.width).toBeLessThanOrEqual(clusterRight);
    expect(box.y + box.height).toBeLessThanOrEqual(clusterBottom);
  }
  const runtimeBoxes = await runtimeNodes.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  );
  for (const box of runtimeBoxes) {
    const outsideHorizontally =
      box.x + box.width < clusterBox.x || box.x > clusterRight;
    const outsideVertically =
      box.y + box.height < clusterBox.y || box.y > clusterBottom;
    expect(outsideHorizontally || outsideVertically).toBe(true);
  }

  // Mermaid names each edge L_<from>_<to>_<index>. Read the name from
  // data-id when present, else from the element id, which has a diagram
  // prefix. The total count guards against a format change that matches
  // nothing.
  const links = await diagram
    .locator("path.flowchart-link")
    .evaluateAll((paths) =>
      paths.map((path) =>
        (path.getAttribute("data-id") ?? path.id)
          .replace(/^(?:.*-)?L_/, "")
          .replace(/_\d+$/, ""),
      ),
    );
  expect(links).toHaveLength(10);
  expect(links.filter((link) => /^flow[A-C]_test/.test(link))).toHaveLength(6);
  expect(links.filter((link) => /^runSuite_run/.test(link))).toHaveLength(2);
  expect(links.filter((link) => /^flow[AB]_run/.test(link))).toHaveLength(2);
  await expect(diagram).toContainText("is executed as");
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
