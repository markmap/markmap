import type { Nodes, Parent, Root } from 'mdast';

const BR = /^<br\s*\/?>$/i;

/** Blocks that hold inline nodes. A line break at their start or end shows nothing. */
const BLOCKS = new Set(['paragraph', 'heading', 'tableCell']);

/** Turn an inline `<br>` into a `break` node, like two trailing spaces in Markdown. */
export function remarkLineBreaks() {
  const visit = (node: Nodes) => {
    if (!('children' in node)) return;
    const children: Nodes[] = [];
    let afterBreak = false;
    for (const child of node.children) {
      if (child.type === 'html' && BR.test(child.value)) {
        // Spaces and a newline around `<br>` are not content: `a <br>\nb` is one break.
        const last = children.at(-1);
        if (last?.type === 'text') last.value = last.value.trimEnd();
        children.push({ type: 'break' });
        afterBreak = true;
        continue;
      }
      visit(child);
      if (afterBreak && child.type === 'text') {
        child.value = child.value.trimStart();
        if (!child.value) continue;
      }
      children.push(child);
      afterBreak = false;
    }
    if (BLOCKS.has(node.type)) {
      while (children.at(-1)?.type === 'break') children.pop();
      while (children[0]?.type === 'break') children.shift();
    }
    (node as Parent).children = children as Parent['children'];
  };
  return (tree: Root) => visit(tree);
}
