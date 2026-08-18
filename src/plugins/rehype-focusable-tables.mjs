/**
 * Make tables keyboard-scrollable.
 *
 * Starlight gives `table` its own `overflow-x: auto`, so a wide table becomes
 * the scrolling element on narrow viewports. A region that scrolls but cannot
 * be focused is unreachable for keyboard-only users: it fails WCAG 2.1.1
 * Keyboard (Level A) and axe reports it as `scrollable-region-focusable`.
 *
 * Adding `tabindex="0"` to the scrolling element itself puts it in the tab
 * order so its hidden columns can be reached with the arrow keys. This is the
 * remedy Deque documents for the rule, and it avoids overriding Starlight's
 * own table layout.
 */
export default function rehypeFocusableTables() {
  return (tree) => {
    visit(tree);
  };
}

function visit(node) {
  if (!node || !Array.isArray(node.children)) return;

  for (const child of node.children) {
    if (child?.type === "element" && child.tagName === "table") {
      child.properties = { ...child.properties, tabIndex: 0 };
    }
    visit(child);
  }
}
