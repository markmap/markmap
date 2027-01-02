import type {
  ContentPlugin,
  FontStyle,
  Inline,
  MarkmapNode,
  Measurer,
  Primitive,
} from '@markmap/core';
import { describe, expect, it } from 'vitest';
import {
  approximateMeasurer,
  classicTheme,
  createCanvasMeasurer,
  defaultContentPlugins,
  fontToCss,
  layoutText,
  sanitizeUrl,
  type TextLayoutOptions,
  transformContent,
} from '.';

const font: FontStyle = {
  family: 'sans-serif',
  size: 10,
  weight: 400,
  style: 'normal',
  lineHeight: 12,
};
/** Every character is 10px wide, so widths are easy to read. */
const mono: Measurer = { measure: (text) => [...text].length * 10 };
const text = (value: string): Inline[] => [{ type: 'text', value }];
const code = (value: string): Inline => ({ type: 'inlineCode', value });
const node: MarkmapNode = {
  id: 'n',
  type: 'listItem',
  content: [],
  notes: [],
  data: {},
  children: [],
};
const theme = { ...classicTheme, codeFontFamily: 'monospace' };
const options = (extra: Partial<TextLayoutOptions> = {}): TextLayoutOptions => ({
  style: { font, fill: 'black' },
  plugins: defaultContentPlugins,
  ctx: { theme, measurer: mono, node },
  ...extra,
});
const layout = (content: Inline[], extra?: Partial<TextLayoutOptions>) =>
  layoutText(content, options(extra));
const lines = (content: Inline[], wrapWidth: number) => {
  const result = layout(content, { wrapWidth });
  const byLine = new Map<number, string>();
  for (const run of result.runs) byLine.set(run.y, (byLine.get(run.y) ?? '') + run.text);
  return [...byLine.values()];
};

const links = (url: string) =>
  layout([{ type: 'link', url, children: text('ab') }]).primitives.filter((p) => p.kind === 'link');

/** The line, x and width of each inline code background. */
const codeBoxes = (content: Inline[], wrapWidth: number) =>
  layout(content, { wrapWidth })
    .primitives.filter((p) => p.kind === 'rect')
    .map((p) => [Math.floor(p.y / font.lineHeight), p.x, p.w]);

describe('approximateMeasurer', () => {
  it('scales with font size and weight', () => {
    const w = approximateMeasurer.measure('Hello', font);
    expect(w).toBeCloseTo(((722 + 556 + 222 + 222 + 556) / 1000) * 10);
    expect(approximateMeasurer.measure('Hello', { ...font, size: 20 })).toBeCloseTo(w * 2);
    expect(approximateMeasurer.measure('Hello', { ...font, weight: 700 })).toBeGreaterThan(w);
  });

  it('treats CJK and emoji as full width', () => {
    expect(approximateMeasurer.measure('中文', font)).toBe(20);
    expect(approximateMeasurer.measure('😀', font)).toBe(10);
  });
});

describe('createCanvasMeasurer', () => {
  it('sets the font and caches results', () => {
    let calls = 0;
    const ctx = {
      font: '',
      measureText: (t: string) => (calls++, { width: t.length }) as TextMetrics,
    };
    const measurer = createCanvasMeasurer(ctx);
    expect(measurer.measure('abc', font)).toBe(3);
    expect(measurer.measure('abc', font)).toBe(3);
    expect(ctx.font).toBe(fontToCss(font));
    expect(calls).toBe(1);
  });
});

describe('layoutText', () => {
  it('keeps a single line when wrapping is off', () => {
    const result = layout(text('hello world'));
    expect(result).toMatchObject({ width: 110, height: 12, lines: 1 });
  });

  it('wraps at spaces and trims them at line ends', () => {
    expect(lines(text('aaa bbb ccc'), 70)).toEqual(['aaa bbb', 'ccc']);
    expect(layout(text('aaa bbb ccc'), { wrapWidth: 70 }).width).toBe(70);
  });

  it('does not wrap at no-break spaces', () => {
    expect(lines(text('aaa 10\u00a0km'), 70)).toEqual(['aaa', '10 km']);
    expect(lines(text('aaa 第\u00a0章'), 60)).toEqual(['aaa', '第 章']);
    // An ordinary space next to one still wraps.
    expect(lines(text('aaa\u00a0 bbb'), 50)).toEqual(['aaa ', 'bbb']);
  });

  it('measures the replacement for characters XML forbids', () => {
    // Canvas measures a backspace as 0px, but U+FFFD is drawn in its place.
    const measurer: Measurer = { measure: (t) => t.replaceAll('\b', '').length * 10 };
    const content: Inline[] = [...text('a\b'), { type: 'strong', children: text('b') }];
    const { runs, width } = layout(content, { ctx: { theme, measurer, node } });
    expect(runs.map((run) => [run.text, run.x])).toEqual([
      ['a\uFFFD', 0],
      ['b', 20],
    ]);
    expect(width).toBe(30);
  });

  it('breaks words longer than the line', () => {
    expect(lines(text('abcdefgh'), 30)).toEqual(['abc', 'def', 'gh']);
  });

  it('breaks between CJK characters but not before closing punctuation', () => {
    // Exact breaks depend on the ICU dictionary, so check the rules instead.
    const result = lines(text('中文换行。中文换行。'), 30);
    expect(result.join('')).toBe('中文换行。中文换行。');
    expect(result.length).toBeGreaterThan(2);
    for (const line of result) {
      expect(line).not.toMatch(/^。/);
      expect([...line.replace(/。$/, '')].length).toBeLessThanOrEqual(3);
    }
  });

  it('does not leave opening brackets and quotes at the end of a line', () => {
    expect(lines(text('中文说明（重要）'), 50)).toEqual(['中文说明', '（重要）']);
    expect(lines(text('中文说明(重要)'), 50)).toEqual(['中文说明', '(重要)']);
    expect(lines(text('中文说明“《重要》”'), 60)).toEqual(['中文说明', '“《重要》”']);
    expect(lines([...text('中文说明（'), code('重要'), ...text('）')], 60)).toEqual([
      '中文说明',
      '（重要）',
    ]);
    // Longer text in brackets still wraps.
    expect(lines(text('（重要内容）'), 30)).toEqual(['（重要', '内容）']);
  });

  it('keeps punctuation together when splitting oversized units', () => {
    const value = 'important(重要)';
    const cases = [
      [50, ['impor', 'tant', '(重要)']],
      [40, ['impo', 'rtan', 't(重', '要)']],
      [60, ['import', 'ant(重', '要)']],
    ] as const;
    for (const [wrapWidth, expected] of cases) {
      expect(lines(text(value), wrapWidth)).toEqual(expected);
      expect(layout(text(value), { wrapWidth }).width).toBeLessThanOrEqual(wrapWidth);
    }
    expect(lines(text('abcde,'), 50)).toEqual(['abcd', 'e,']);
    expect(lines(text('important(“重要”)'), 50)).toEqual(['impor', 'tant', '(“重', '要”)']);
  });

  it('preserves explicit breaks and allows punctuation to split when it cannot fit', () => {
    const value = 'important(重要)';
    expect(lines(text(value), 10)).toEqual([...value]);
    expect(lines(text(value), 0)).toEqual([value]);
    expect(lines(text('aaaa( 重要)'), 50)).toEqual(['aaaa(', '重要)']);
    expect(lines([...text('aaaa('), { type: 'break' }, ...text('重要)')], 50)).toEqual([
      'aaaa(',
      '重要)',
    ]);
  });

  it('does not make a line overfull by joining punctuation to padded text', () => {
    const plugin: ContentPlugin = {
      name: 'padded',
      styles: { strong: () => ({ decoration: { padding: 2 } }) },
    };
    const result = layout(
      [...text('abc('), { type: 'strong', children: text('重') }, ...text(')')],
      { plugins: [...defaultContentPlugins, plugin], wrapWidth: 20 },
    );
    expect(result.width).toBe(20);
    expect(result.runs.map((run) => run.text)).toEqual(['ab', 'c(', '重', ')']);
  });

  it('keeps punctuation attached to words', () => {
    expect(lines(text('aa bb, cc'), 50)).toEqual(['aa', 'bb,', 'cc']);
  });

  it('honors hard breaks', () => {
    expect(lines([...text('a'), { type: 'break' }, ...text('b')], 0)).toEqual(['a', 'b']);
  });

  it('treats soft line breaks as spaces', () => {
    expect(lines(text('a\nb'), 0)).toEqual(['a b']);
  });

  it('splits styles into runs with their own fonts', () => {
    const { runs } = layout([
      ...text('a '),
      { type: 'strong', children: text('b') },
      { type: 'emphasis', children: text('c') },
      { type: 'link', url: 'https://x.y', children: text('d') },
    ]);
    expect(runs.map((r) => [r.text, r.x, r.font.weight, r.font.style, r.fill])).toEqual([
      ['a ', 0, 400, 'normal', 'black'],
      ['b', 20, 700, 'normal', 'black'],
      ['c', 30, 400, 'italic', 'black'],
      ['d', 40, 400, 'normal', 'var(--mm-link)'],
    ]);
  });

  it('pads inline code and draws its background', () => {
    const { runs, primitives, width } = layout([
      ...text('a'),
      { type: 'inlineCode', value: 'bc' },
      ...text('d'),
    ]);
    expect(runs.map((r) => [r.text, r.x, r.font.family])).toEqual([
      ['a', 0, 'sans-serif'],
      ['bc', 12, 'monospace'],
      ['d', 34, 'sans-serif'],
    ]);
    expect(width).toBe(44);
    expect(primitives[0]).toMatchObject({ kind: 'rect', x: 10, w: 24, fill: 'var(--mm-code-bg)' });
  });

  it('wraps the opening padding of inline code together with its text', () => {
    expect(codeBoxes([...text('中文'), code('code')], 50)).toEqual([[1, 0, 44]]);
    expect(codeBoxes([...text('aaa '), code('测试')], 45)).toEqual([[1, 0, 24]]);
    expect(codeBoxes([...text('aaaa '), code(' ')], 55)).toEqual([[1, 0, 14]]);
  });

  it('keeps the padding of inline code on its first and last characters when breaking it', () => {
    expect(codeBoxes([code('abcde')], 30)).toEqual([
      [0, 0, 22],
      [1, 0, 20],
      [2, 0, 12],
    ]);
    expect(codeBoxes([...text('aa'), code('bc')], 20)).toEqual([
      [1, 0, 12],
      [2, 0, 12],
    ]);
  });

  it('wraps after inline code that ends with a space', () => {
    expect(lines([code('a '), ...text('world')], 60)).toEqual(['a ', 'world']);
  });

  it('decorates spans across lines and nested styles', () => {
    const { primitives } = layout(
      [{ type: 'delete', children: [...text('aa '), { type: 'mark', children: text('bb cc') }] }],
      { wrapWidth: 50 },
    );
    const of = (kind: Primitive['kind']) => primitives.filter((p) => p.kind === kind);
    // Strike on both lines; highlight on both lines, starting at "bb".
    expect(of('path').map((p) => (p as { d: string }).d)).toEqual([
      expect.stringMatching(/^M0,\S+H50$/),
      expect.stringMatching(/^M0,\S+H20$/),
    ]);
    expect(of('rect').map((p) => [(p as { x: number }).x, (p as { w: number }).w])).toEqual([
      [30, 20],
      [0, 20],
    ]);
  });

  it('adds link areas for safe URLs only', () => {
    expect(links('https://markmap.js.org')).toEqual([
      { kind: 'link', href: 'https://markmap.js.org', rect: { x: 0, y: 0, width: 20, height: 12 } },
    ]);
    expect(links('javascript:alert(1)')).toEqual([]);
  });

  it('places atoms on the baseline and grows the line for tall ones', () => {
    const tall: ContentPlugin = {
      name: 'tall',
      atoms: {
        // Any inline type works; footnote references stand in for formulas or icons.
        footnoteReference: {
          measure: () => ({ width: 15, height: 30, baseline: 25 }),
          render: (_inline, box) => [
            { kind: 'rect', x: box.x, y: box.y, w: box.width, h: box.height },
          ],
        },
      },
    };
    const result = layout(
      [...text('a'), { type: 'footnoteReference', identifier: 'x' }, ...text('b')],
      {
        plugins: [...defaultContentPlugins, tall],
      },
    );
    expect(result.runs.map((r) => [r.text, r.x, r.y])).toEqual([
      ['a', 0, 25],
      ['b', 25, 25],
    ]);
    expect(result.primitives.at(-1)).toEqual({ kind: 'rect', x: 10, y: 0, w: 15, h: 30 });
    expect(result.height).toBe(30);
  });

  it('keeps punctuation on the same line as the atom before it', () => {
    const box: ContentPlugin = {
      name: 'box',
      atoms: {
        footnoteReference: {
          measure: () => ({ width: 20, height: 10, baseline: 10 }),
          render: (_inline, { x, y, width: w, height: h }) => [{ kind: 'rect', x, y, w, h }],
        },
      },
    };
    const place = (after: Inline[]) => {
      const { runs, primitives } = layout(
        [...text('aaa '), { type: 'footnoteReference', identifier: 'x' }, ...after],
        { plugins: [...defaultContentPlugins, box], wrapWidth: 60 },
      );
      const atom = primitives.find((p) => p.kind === 'rect') as { x: number; y: number };
      return { atom: [atom.x, atom.y], runs: runs.map((r) => [r.text, r.x, r.y]) };
    };
    // The atom alone fits on the first line, but not with the period.
    expect(place(text('. b'))).toEqual({
      atom: [0, 12],
      runs: [
        ['aaa', 0, 9.5],
        ['. b', 20, 22],
      ],
    });
    expect(place([{ type: 'strong', children: text('.') }]).atom).toEqual([0, 12]);
    // Other text may still start a line.
    expect(place(text('b'))).toEqual({
      atom: [40, 0],
      runs: [
        ['aaa ', 0, 10],
        ['b', 0, 22],
      ],
    });
  });

  it('keeps an opening bracket on the same line as the atom after it', () => {
    let width = 20;
    const box: ContentPlugin = {
      name: 'box',
      atoms: {
        footnoteReference: {
          measure: () => ({ width, height: 10, baseline: 10 }),
          render: (_inline, { x, y, width: w, height: h }) => [{ kind: 'rect', x, y, w, h }],
        },
      },
    };
    const place = () => {
      const { runs, primitives } = layout(
        [...text('aaa ('), { type: 'footnoteReference', identifier: 'x' }, ...text(')')],
        { plugins: [...defaultContentPlugins, box], wrapWidth: 60 },
      );
      const atom = primitives.find((p) => p.kind === 'rect') as { x: number; y: number };
      return { atom: [atom.x, atom.y], runs: runs.map((r) => [r.text, r.x, r.y]) };
    };
    expect(place()).toEqual({
      atom: [10, 12],
      runs: [
        ['aaa', 0, 9.5],
        ['(', 0, 22],
        [')', 30, 22],
      ],
    });
    // Nothing to keep together when the atom needs a line of its own.
    width = 60;
    expect(place()).toMatchObject({ atom: [0, 24] });
  });

  it('breaks after an atom when it cannot share a line with the text stuck to it', () => {
    const box: ContentPlugin = {
      name: 'box',
      atoms: {
        footnoteReference: {
          measure: () => ({ width: 80, height: 10, baseline: 10 }),
          render: (_inline, { x, y, width: w, height: h }) => [{ kind: 'rect', x, y, w, h }],
        },
      },
    };
    const place = (after: string) => {
      const content: Inline[] = [{ type: 'footnoteReference', identifier: 'x' }, ...text(after)];
      const { runs, primitives } = layout(content, {
        plugins: [...defaultContentPlugins, box],
        wrapWidth: 150,
      });
      const atom = primitives.find((p) => p.kind === 'rect') as { y: number };
      return { atomY: atom.y, runs: runs.map((r) => [r.text, r.x, r.y]) };
    };
    expect(place(':explanation')).toEqual({ atomY: 0, runs: [[':explanation', 0, 22]] });
    expect(place('...):note')).toEqual({ atomY: 0, runs: [['...):note', 0, 22]] });
    // The rest is split only when it is wider than a line by itself.
    expect(place(':internationalization')).toEqual({
      atomY: 0,
      runs: [
        [':internationali', 0, 22],
        ['zation', 0, 34],
      ],
    });
  });

  it('breaks after an atom that follows opening padding', () => {
    const plugin: ContentPlugin = {
      name: 'padded',
      styles: { strong: () => ({ decoration: { padding: 2 } }) },
      atoms: {
        footnoteReference: {
          measure: () => ({ width: 80, height: 10, baseline: 10 }),
          render: () => [],
        },
      },
    };
    const children: Inline[] = [
      { type: 'footnoteReference', identifier: 'x' },
      ...text(':explanation'),
    ];
    const { runs } = layout([{ type: 'strong', children }], {
      plugins: [...defaultContentPlugins, plugin],
      wrapWidth: 150,
    });
    expect(runs.map((r) => r.text)).toEqual([':explanation']);
  });

  it('adds a checkbox for task items', () => {
    const task = { ...node, content: text('todo'), data: { checked: true } };
    const content = transformContent(defaultContentPlugins, { theme, measurer: mono, node: task });
    expect(content[0]).toEqual({ type: 'checkbox', checked: true });
    const result = layout(content);
    expect(result.runs[0].x).toBeGreaterThan(8);
    expect(result.primitives.some((p) => p.kind === 'path')).toBe(true);
  });

  it('shows the number of ordered list items, on the line of the first word', () => {
    const item = { ...node, content: text('internationalization'), data: { listIndex: 2 } };
    const ctx = { theme, measurer: mono, node: item };
    const content = transformContent(defaultContentPlugins, ctx);
    expect(layout(content).runs.map((r) => r.text)).toEqual(['2. internationalization']);
    const [first] = layout(content, { wrapWidth: 150 }).runs;
    expect(first.text).toMatch(/^2\. inter/);
  });

  it('puts the number before the checkbox', () => {
    const task = { ...node, content: text('todo'), data: { checked: false, listIndex: 1 } };
    const ctx = { theme, measurer: mono, node: task };
    const content = transformContent(defaultContentPlugins, ctx);
    expect(content.map((c) => c.type)).toEqual(['text', 'checkbox', 'text']);
  });
});

describe('sanitizeUrl', () => {
  it.each([
    ['https://a.b/c', true],
    ['mailto:a@b.c', true],
    ['#anchor', true],
    ['/abs', true],
    ['./rel', true],
    ['page.html?x=1', true],
    ['javascript:alert(1)', false],
    [' JavaScript:alert(1)', false],
    ['data:text/html,x', false],
  ])('%s', (url, safe) => {
    expect(sanitizeUrl(url) !== undefined).toBe(safe);
  });
});

describe('note marker', () => {
  const withNotes: MarkmapNode = {
    ...node,
    content: text('label'),
    notes: [{ block: { type: 'paragraph', children: text('note') }, after: 0 }],
  };

  it('adds a dot and a hit area after the label', () => {
    const ctx = { theme, measurer: mono, node: withNotes };
    const content = transformContent(defaultContentPlugins, ctx);
    expect(content.at(-1)).toEqual({ type: 'noteMarker', count: 1 });
    const { primitives, width } = layout(content, { ctx });
    const dot = primitives.find((p) => p.kind === 'rect');
    const hit = primitives.find((p) => p.kind === 'hit');
    expect(dot).toMatchObject({ fill: 'var(--mm-note-dot)' });
    expect((dot as { x: number }).x).toBeGreaterThan(50);
    expect(width).toBeGreaterThan(50);
    expect(hit).toMatchObject({ action: 'notes' });
  });

  it('adds nothing without notes', () => {
    const content = transformContent(defaultContentPlugins, { theme, measurer: mono, node });
    expect(content).toEqual([]);
  });
});
