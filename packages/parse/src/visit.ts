import type { Nodes } from 'mdast';

/** Call `fn` on every node, children before their parent. */
export function visit(node: Nodes, fn: (node: Nodes) => void) {
  if ('children' in node) {
    for (const child of node.children) visit(child, fn);
  }
  fn(node);
}
