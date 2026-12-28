import type { MarkmapNode } from '@markmap/core';
import type { FootnoteDefinition, Nodes, Root, RootContent } from 'mdast';
import { visit } from './visit';

/** Blocks that render as nothing. */
const HIDDEN = new Set(['html', 'definition', 'footnoteDefinition']);

/**
 * Give each node the footnotes it refers to, wherever they are defined. A label does not
 * show its references, so there the text of the footnote becomes a note of its own.
 */
export function attachFootnotes(
  root: MarkmapNode,
  mdast: Root,
  attach: (node: MarkmapNode, block: RootContent) => void,
) {
  const definitions = new Map<string, FootnoteDefinition>();
  visit(mdast, (node) => {
    if (node.type === 'footnoteDefinition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    }
  });
  if (!definitions.size) return;

  const addTo = (node: MarkmapNode) => {
    const seen = new Set<string>();
    const take = (block: Nodes) => {
      const found: FootnoteDefinition[] = [];
      visit(block, (child) => {
        if (child.type !== 'footnoteReference' || seen.has(child.identifier)) return;
        seen.add(child.identifier);
        const definition = definitions.get(child.identifier);
        if (definition) found.push(definition);
      });
      return found;
    };
    // The list grows on the way: footnotes can refer to other footnotes.
    const fromNotes = () => {
      for (const note of node.notes) {
        for (const definition of take(note.block as Nodes)) attach(node, definition);
      }
    };
    fromNotes();
    for (const definition of take({ type: 'paragraph', children: node.content as never })) {
      for (const block of definition.children) {
        if (!HIDDEN.has(block.type)) attach(node, block);
      }
    }
    fromNotes();
    node.children.forEach(addTo);
  };
  addTo(root);
}
