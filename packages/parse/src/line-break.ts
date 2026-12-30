import type { Nodes, Parent, Root } from 'mdast';

const BR = /^<br\s*\/?>$/i;

/** Blocks that hold inline nodes. A line break at their start or end shows nothing. */
const BLOCKS = new Set(['paragraph', 'heading', 'tableCell']);

const isShown = (node: Nodes) => node.type !== 'break' && node.type !== 'html';

/** Drop line breaks at the edges. Other raw HTML is dropped later, so look past it. */
function trimBreaks(nodes: Nodes[]): Nodes[] {
  // Formatting wrappers do not themselves occupy a line.
  const leaves: Nodes[] = [];
  const collect = (node: Nodes) => {
    if ('children' in node) node.children.forEach(collect);
    else leaves.push(node);
  };
  nodes.forEach(collect);
  const start = leaves.findIndex(isShown);
  const end = leaves.findLastIndex(isShown);
  const dropped = new Set(
    leaves.filter((node, i) => node.type === 'break' && (i <= start || i >= end)),
  );
  if (!dropped.size) return nodes;
  const clean = (children: Nodes[]): Nodes[] =>
    children.flatMap((node) => {
      if (dropped.has(node)) return [];
      if ('children' in node) {
        const nested = clean(node.children);
        if (!nested.length && node.children.length) return [];
        (node as Parent).children = nested as Parent['children'];
      }
      return [node];
    });
  return clean(nodes);
}

/** Drop spaces at the end of `nodes`, also looking past raw HTML. */
function trimSpaces(nodes: Nodes[]) {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.type === 'html') continue;
    if (node.type !== 'text') return;
    node.value = node.value.trimEnd();
    if (node.value) return;
    nodes.splice(i, 1);
  }
}

/**
 * Turn an inline `<br>` into a `break` node, like two trailing spaces in Markdown. A `<br>`
 * between blocks is left alone for later steps to drop.
 */
export function remarkLineBreaks() {
  const visit = (node: Nodes, inline: boolean) => {
    if (!('children' in node)) return;
    const isBlock = BLOCKS.has(node.type);
    const children: Nodes[] = [];
    let afterBreak = false;
    for (const child of node.children) {
      if (child.type === 'html') {
        if ((inline || isBlock) && BR.test(child.value)) {
          // Spaces and a newline around `<br>` are not content: `a <br>\nb` is one break.
          trimSpaces(children);
          children.push({ type: 'break' });
          afterBreak = true;
        } else {
          children.push(child);
        }
        continue;
      }
      visit(child, inline || isBlock);
      if (afterBreak && child.type === 'text') {
        child.value = child.value.trimStart();
        if (!child.value) continue;
      }
      children.push(child);
      afterBreak = false;
    }
    (node as Parent).children = (isBlock ? trimBreaks(children) : children) as Parent['children'];
  };
  return (tree: Root) => visit(tree, false);
}
