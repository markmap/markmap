import {
  type LayoutNode,
  type LayoutResult,
  oppositeSide,
  type Side,
  unionRects,
} from '@markmap/core';

const mirrorSide = (side: Side): Side =>
  side === 'left' || side === 'right' ? oppositeSide(side) : side;

/** Flip a layout left to right, for right-to-left maps. The input is left as is. */
export function mirrorLayout(layout: LayoutResult): LayoutResult {
  const byId = new Map<string, LayoutNode>();
  const nodes = layout.nodes.map((item) => {
    const { rect } = item;
    const mirrored: LayoutNode = {
      ...item,
      rect: { ...rect, x: -rect.x - rect.width },
      direction: mirrorSide(item.direction),
    };
    byId.set(item.node.id, mirrored);
    return mirrored;
  });
  // Link the copies to each other instead of to the originals.
  for (const item of nodes) {
    item.parent = item.parent && byId.get(item.parent.node.id);
    item.children = item.children.map((child) => byId.get(child.node.id)!);
  }
  return { nodes, byId, bounds: unionRects(nodes.map((n) => n.rect)) };
}
