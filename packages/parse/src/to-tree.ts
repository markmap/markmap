import { assignIds, type Note, type MarkmapNode, type MdastBlock } from '@markmap/core';
import type { List, ListItem, Node, PhrasingContent, Root, RootContent } from 'mdast';
import { attachFootnotes } from './footnotes';

export interface ToTreeOptions {
  /** Title for a synthesized root, usually from frontmatter. */
  title?: string;
}

/**
 * Convert an mdast tree into a Markmap tree.
 *
 * - Headings nest by depth; list items nest under the heading or item that contains them.
 * - Other blocks become notes of the node that owns them. Blocks before the first
 *   heading attach to the root.
 * - A lone top-level H1 becomes the root, unless `title` is given.
 * - Footnotes become notes of the nodes that refer to them.
 * - Raw HTML, frontmatter and link definitions are dropped. A `<!-- markmap: … -->`
 *   comment in a label sets node options: `fold` folds the node, `foldAll` folds it
 *   and everything below, and `color=…` colors it and everything below.
 */
export function toTree(mdast: Root, options: ToTreeOptions = {}): MarkmapNode {
  let root = createNode('root', options.title ? [{ type: 'text', value: options.title }] : []);
  const stack: { depth: number; node: MarkmapNode }[] = [{ depth: 0, node: root }];

  for (const block of mdast.children) {
    if (block.type === 'heading') {
      while (stack.length > 1 && stack.at(-1)!.depth >= block.depth) stack.pop();
      const node = createNode('heading', block.children, block);
      node.data.depth = block.depth;
      stack.at(-1)!.node.children.push(node);
      stack.push({ depth: block.depth, node });
    } else {
      addBlock(stack.at(-1)!.node, block);
    }
  }

  if (!options.title) root = promoteSingleH1(root);
  attachFootnotes(root, mdast, (node, block) => attach(node, block as MdastBlock));
  return assignIds(root);
}

function createNode(type: string, label: PhrasingContent[], source?: Node): MarkmapNode {
  const { content, directives } = readLabel(label);
  const node: MarkmapNode = { id: '', type, content, notes: [], data: {}, children: [] };
  if (directives.has('fold')) node.data.fold = true;
  if (directives.has('foldAll')) node.data.foldAll = true;
  const color = directives.get('color');
  if (color) node.data.color = color;
  const start = source?.position?.start.offset;
  const end = source?.position?.end.offset;
  if (start != null && end != null) node.position = { start, end };
  return node;
}

function addBlock(parent: MarkmapNode, block: RootContent) {
  switch (block.type) {
    case 'list':
      addList(parent, block);
      return;
    case 'html':
    case 'yaml':
    case 'definition':
    case 'footnoteDefinition':
      return;
    default:
      attach(parent, block as MdastBlock);
  }
}

function addList(parent: MarkmapNode, list: List) {
  list.children.forEach((item, i) => parent.children.push(fromListItem(item, list, i)));
}

function fromListItem(item: ListItem, list: List, index: number): MarkmapNode {
  const [first, ...rest] = item.children;
  // `- # Title` uses the heading as the label too.
  const hasLabel = first?.type === 'paragraph' || first?.type === 'heading';
  const node = createNode('listItem', hasLabel ? first.children : [], item);
  if (list.ordered) {
    node.data.ordered = true;
    // Only the first number in the source counts, as in HTML.
    node.data.listIndex = (list.start ?? 1) + index;
  }
  if (item.checked != null) node.data.checked = item.checked;
  for (const block of hasLabel ? rest : item.children) addBlock(node, block);
  return node;
}

function attach(node: MarkmapNode, block: MdastBlock) {
  const note: Note = { block: stripPositions(block), after: node.children.length };
  node.notes.push(note);
}

function promoteSingleH1(root: MarkmapNode): MarkmapNode {
  const [only] = root.children;
  if (root.children.length !== 1 || only.type !== 'heading' || only.data.depth !== 1) return root;
  // Blocks before the H1 come first in source order.
  only.notes = [...root.notes.map((a) => ({ ...a, after: 0 })), ...only.notes];
  return only;
}

/** Drop mdast `position` fields so the tree stays small and serializable. */
function stripPositions<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripPositions) as T;
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (key !== 'position') result[key] = stripPositions(child);
    }
    return result as T;
  }
  return value;
}

const DIRECTIVE = /^<!--\s*markmap:\s*([\s\S]*?)\s*-->$/;

/** `name`, `name=value`, `name="a value"` or `name='a value'`, as in HTML attributes. */
const ATTRIBUTE = /([^\s=]+)(?:=(?:"([^"]*)"|'([^']*)'|(\S+)))?/g;

/** Read the directives in a comment. Those without a value map to an empty string. */
function readDirectives(text: string): [name: string, value: string][] {
  return [...text.matchAll(ATTRIBUTE)].map(([, name, double, single, bare]) => [
    name,
    (double ?? single ?? bare ?? '').trim(),
  ]);
}

/** Drop raw HTML from a label, collecting `<!-- markmap: … -->` directives on the way. */
function readLabel(label: PhrasingContent[]): {
  content: PhrasingContent[];
  directives: Map<string, string>;
} {
  const directives = new Map<string, string>();
  const clean = (nodes: PhrasingContent[]): PhrasingContent[] =>
    nodes.flatMap((node): PhrasingContent[] => {
      if (node.type === 'html') {
        const match = node.value.trim().match(DIRECTIVE);
        if (match)
          for (const [name, value] of readDirectives(match[1])) directives.set(name, value);
        return [];
      }
      if ('children' in node)
        return [
          { ...node, children: clean(node.children as PhrasingContent[]) } as PhrasingContent,
        ];
      return [node];
    });
  const content = stripPositions(clean(label));
  // `Label <!-- markmap: fold -->` leaves a trailing space behind.
  const last = content.at(-1);
  if (last?.type === 'text') {
    last.value = last.value.trimEnd();
    if (!last.value) content.pop();
  }
  return { content, directives };
}
