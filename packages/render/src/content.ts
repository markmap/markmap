import type { NoteMarker, Checkbox, ContentPlugin, Inline } from '@markmap/core';

const SAFE_URL = /^(?:https?:|mailto:|tel:|#|\/|\.{1,2}\/|[^:/?#]*(?:[/?#]|$))/i;

/** Keep http(s), mailto, tel and relative URLs. Anything else, such as `javascript:`, is dropped. */
export function sanitizeUrl(url: string): string | undefined {
  const trimmed = url.trim();
  return SAFE_URL.test(trimmed) ? trimmed : undefined;
}

/** Bold, italic, inline code, links, strikethrough, highlight, list numbers and task checkboxes. */
export const basicContent: ContentPlugin = {
  name: 'basic',
  transform(content, node) {
    const { checked, listIndex } = node.data;
    const before: Inline[] = [];
    // The no-break space keeps the number on the line of the first word.
    if (typeof listIndex === 'number') before.push({ type: 'text', value: `${listIndex}.\u00a0` });
    if (typeof checked === 'boolean') before.push({ type: 'checkbox', checked } satisfies Checkbox);
    return before.length ? [...before, ...content] : content;
  },
  styles: {
    strong: () => ({ font: { weight: 700 } }),
    emphasis: () => ({ font: { style: 'italic' } }),
    delete: (_inline, style) => ({ decoration: { strike: style.fill } }),
    mark: () => ({ decoration: { background: 'var(--mm-mark-bg)', radius: 2 } }),
    inlineCode: (_inline, style, ctx) => ({
      direction: 'ltr',
      font: {
        family: ctx.theme.codeFontFamily,
        size: style.font.size * 0.875,
        weight: 400,
        style: 'normal',
      },
      fill: 'var(--mm-code-text)',
      decoration: { background: 'var(--mm-code-bg)', radius: 3, padding: style.font.size * 0.2 },
    }),
    link: (inline) => {
      const href = sanitizeUrl(inline.url);
      return { fill: 'var(--mm-link)', decoration: href ? { href } : undefined };
    },
  },
  atoms: {
    checkbox: {
      measure(_inline, style) {
        const size = Math.round(style.font.size * 0.8);
        // The box sits on the baseline, with a small gap between it and the text.
        return { width: size + style.font.size * 0.35, height: size, baseline: size };
      },
      render(inline, box, style, ctx) {
        const size = box.height;
        const x = ctx.direction === 'rtl' ? box.x + box.width - size : box.x;
        const { y } = box;
        const stroke = Math.max(1, style.font.size / 12);
        const frame = {
          kind: 'rect' as const,
          x: x + stroke / 2,
          y: y + stroke / 2,
          w: size - stroke,
          h: size - stroke,
          r: size * 0.2,
          stroke: 'var(--mm-checkbox)',
          strokeWidth: stroke,
          fill: inline.checked ? 'var(--mm-checkbox)' : 'none',
        };
        if (!inline.checked) return [frame];
        return [
          frame,
          {
            kind: 'path',
            d: `M${x + size * 0.25},${y + size * 0.52}L${x + size * 0.43},${y + size * 0.7}L${x + size * 0.76},${y + size * 0.32}`,
            stroke: 'var(--mm-bg)',
            strokeWidth: stroke * 1.5,
          },
        ];
      },
    },
  },
};

/**
 * Adds a dot after the label of nodes with notes, with a hit area that asks the
 * view to open them. The dot is exported; the hit area is interactive-only.
 */
export const noteContent: ContentPlugin = {
  name: 'notes',
  transform(content, node) {
    const count = node.notes.length;
    if (!count) return content;
    return [...content, { type: 'noteMarker', count } satisfies NoteMarker] as Inline[];
  },
  atoms: {
    noteMarker: {
      measure(_inline, style) {
        const dot = Math.round(style.font.size * 0.4);
        const gap = style.font.size * 0.35;
        // Center the dot on the middle of lowercase letters.
        return { width: gap + dot, height: dot, baseline: dot / 2 + style.font.size * 0.27 };
      },
      render(_inline, box, _style, ctx) {
        const dot = box.height;
        const x = ctx.direction === 'rtl' ? box.x : box.x + box.width - dot;
        const hit = Math.max(16, dot * 2.5);
        return [
          { kind: 'rect', x, y: box.y, w: dot, h: dot, r: dot / 2, fill: 'var(--mm-note-dot)' },
          {
            kind: 'hit',
            action: 'notes',
            rect: {
              x: x + dot / 2 - hit / 2,
              y: box.y + dot / 2 - hit / 2,
              width: hit,
              height: hit,
            },
          },
        ];
      },
    },
  },
};
