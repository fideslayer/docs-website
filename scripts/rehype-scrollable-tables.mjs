// Starlight renders markdown tables as horizontally scrollable blocks on
// narrow viewports. A scrollable region must be keyboard-reachable
// (WCAG 2.1.1, axe scrollable-region-focusable), so tables get tabindex="0".
export default function rehypeScrollableTables() {
  return function transform(tree) {
    walk(tree);
  };
}

function walk(node) {
  if (node.tagName === "table") {
    node.properties = { ...node.properties, tabIndex: 0 };
  }
  for (const child of node.children ?? []) {
    walk(child);
  }
}
