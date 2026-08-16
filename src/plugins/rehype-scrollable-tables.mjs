/**
 * Wrap every Markdown table in a keyboard-focusable, labelled scroll container.
 *
 * Starlight styles tables as `display: block; overflow: auto`, so a wide table
 * becomes its own scroll container. A scroll container that cannot receive
 * focus is unreachable by keyboard, which fails WCAG 2.1.1 Keyboard (level A)
 * and is reported by axe as `scrollable-region-focusable`.
 *
 * Moving the overflow onto a `tabindex="0"` wrapper (see `.table-scroll` in
 * `src/styles/custom.css`) makes the region keyboard scrollable and lets the
 * table keep its native `display: table` semantics.
 */

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

function textOf(node) {
  if (node.type === "text") return node.value;
  if (!Array.isArray(node.children)) return "";
  return node.children.map(textOf).join("");
}

/** Name the region after its `<caption>`, else the nearest preceding heading. */
function labelFor(table, siblings, index) {
  const caption = table.children?.find(
    (child) => child.type === "element" && child.tagName === "caption",
  );
  const captionText = caption ? textOf(caption).trim() : "";
  if (captionText) return captionText;

  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const previous = siblings[cursor];
    if (previous.type !== "element" || !HEADINGS.has(previous.tagName))
      continue;
    const headingText = textOf(previous).trim();
    if (headingText) return `${headingText} table`;
    break;
  }

  return "Table";
}

export default function rehypeScrollableTables() {
  return (tree) => {
    const walk = (node) => {
      if (!Array.isArray(node.children)) return;

      node.children.forEach((child, index) => {
        if (child.type === "element" && child.tagName === "table") {
          node.children[index] = {
            type: "element",
            tagName: "div",
            properties: {
              className: ["table-scroll"],
              tabIndex: 0,
              role: "region",
              "aria-label": labelFor(child, node.children, index),
            },
            children: [child],
          };
          return;
        }
        walk(child);
      });
    };

    walk(tree);
  };
}
