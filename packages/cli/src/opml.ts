import { type MarkmapNode, toPlainText } from '@markmap/core';
import { escapeXml } from '@markmap/render';

function label(node: MarkmapNode) {
  // XML 1.0 forbids some characters even in character references.
  const text = toPlainText(node.content).replace(
    /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
    '\uFFFD',
  );
  // Literal whitespace in an XML attribute is normalized to spaces.
  return escapeXml(text).replace(/[\t\n\r]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function outline(node: MarkmapNode): string {
  const start = `<outline text="${label(node)}"`;
  if (!node.children.length) return `${start}/>`;
  return `${start}>${node.children.map(outline).join('')}</outline>`;
}

/** Export the underlying tree, including children hidden by fold directives. */
export function toOpml(root: MarkmapNode): string {
  const title = label(root);
  const head = title ? `<head><title>${title}</title></head>` : '<head/>';
  // Skip the synthetic parent of top-level items. OPML requires at least one outline.
  const nodes = root.type === 'root' && !title && root.children.length ? root.children : [root];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<opml version="2.0">${head}<body>${nodes.map(outline).join('')}</body></opml>\n`
  );
}
