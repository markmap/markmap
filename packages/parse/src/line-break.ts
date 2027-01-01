import type { Nodes, Parent, Root } from 'mdast';

const BR = /^<br\s*\/?>$/i;

/** Blocks that hold inline nodes. A line break at their start or end shows nothing. */
const BLOCKS = new Set(['paragraph', 'heading', 'tableCell']);

/**
 * Drop line breaks at one edge, also inside formatting, and formatting left empty. Other raw
 * HTML is dropped later, so look past it. Returns whether there is anything else to show.
 */
function trimBreaks(nodes: Nodes[], atEnd: boolean): boolean {
  for (const node of atEnd ? [...nodes].reverse() : [...nodes]) {
    if (node.type === 'html') continue;
    if ('children' in node) {
      if (trimBreaks(node.children, atEnd)) return true;
      if (node.children.length) continue;
    } else if (node.type !== 'break') return true;
    nodes.splice(nodes.indexOf(node), 1);
  }
  return false;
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
    if (isBlock) {
      trimBreaks(children, false);
      trimBreaks(children, true);
    }
    (node as Parent).children = children as Parent['children'];
  };
  return (tree: Root) => visit(tree, false);
}
