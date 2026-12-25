import type { LayoutNode, MarkmapNode, Primitive } from '@markmap/core';
import { parse } from '@markmap/parse';
import { describe, expect, it } from 'vitest';
import {
  builtinLayouts,
  layoutTree,
  mirrorLayout,
  primitivesToSVG,
  type RenderOptions,
  renderTree,
  resolveRenderOptions,
} from '.';

/** Every character is 10px wide. */
const measurer = { measure: (text: string) => text.length * 10 };
const render = (md: string, options: Partial<RenderOptions> = {}) =>
  renderTree(parse(md).root, { measurer, ...options });
/** Label of the root, as `[text, x, direction]`. */
const runs = (md: string, options?: Partial<RenderOptions>) =>
  render(md, options).state.nodes[0].text.runs.map((r) => [r.text, r.x, r.direction]);
const rootPrimitives = (md: string, options?: Partial<RenderOptions>) =>
  render(md, options).state.nodes[0].text.primitives;
const ofKind = <K extends Primitive['kind']>(list: Primitive[], kind: K) =>
  list.filter((p): p is Extract<Primitive, { kind: K }> => p.kind === kind);

describe('mirrored layouts', () => {
  const md = '# r\n## a\n- a1\n- a2\n## b\n- b1\n## c';

  it.each(Object.values(builtinLayouts))('flips $name', (layout) => {
    const ltr = render(md, { layout }).layout;
    const rtl = render(md, { layout, direction: 'rtl' }).layout;
    const flip = { left: 'right', right: 'left', top: 'top', bottom: 'bottom' };
    expect(rtl.nodes.map((n) => n.node.id)).toEqual(ltr.nodes.map((n) => n.node.id));
    rtl.nodes.forEach((item, i) => {
      const { rect, direction } = ltr.nodes[i];
      expect(item.rect.x).toBeCloseTo(-rect.x - rect.width);
      expect(item.rect.y).toBe(rect.y);
      expect(item.direction).toBe(flip[direction]);
    });
  });

  it('links the copies to each other and keeps the input', () => {
    const { root } = parse(md);
    const sizes = new Map<string, { width: number; height: number }>();
    const visit = (node: MarkmapNode) => {
      sizes.set(node.id, { width: 10, height: 10 });
      node.children.forEach(visit);
    };
    visit(root);
    const input = layoutTree(root, { sizes });
    const result = mirrorLayout(input);
    const check = (item: LayoutNode) => {
      expect(result.byId.get(item.node.id)).toBe(item);
      for (const child of item.children) {
        expect(child.parent).toBe(item);
        check(child);
      }
    };
    check(result.nodes[0]);
    expect(input.nodes[0].direction).toBe('right');
    expect(input.nodes[1].parent).toBe(input.nodes[0]);
  });
});

describe('label direction', () => {
  it('orders styled right-to-left text, also in left-to-right maps', () => {
    const md = '# אב **גד** הו';
    const expected = [
      ['אב ', 50, 'rtl'],
      ['גד', 30, 'rtl'],
      [' הו', 0, 'rtl'],
    ];
    expect(runs(md)).toEqual(expected);
    expect(runs(md, { direction: 'rtl' })).toEqual(expected);
  });

  it('puts closing punctuation at the end for the base direction', () => {
    expect(runs('# אב!')).toEqual([
      ['אב', 0, 'rtl'],
      ['!', 20, undefined],
    ]);
    expect(runs('# אב!', { direction: 'rtl' })).toEqual([['אב!', 0, 'rtl']]);
  });

  it('keeps left-to-right words readable inside right-to-left text', () => {
    expect(runs('# אב cd הו', { direction: 'rtl' })).toEqual([
      ['אב ', 50, 'rtl'],
      ['cd', 30, undefined],
      [' הו', 0, 'rtl'],
    ]);
  });

  it('keeps inline code left to right, with its background around it', () => {
    const md = '# אב `--x` גד';
    const code = runs(md, { direction: 'rtl' }).find(([text]) => text === '--x')!;
    expect(code[2]).toBeUndefined();
    const [background] = ofKind(rootPrimitives(md, { direction: 'rtl' }), 'rect');
    expect(background.x).toBeLessThan(code[1] as number);
    expect(background.x + background.w).toBeGreaterThan((code[1] as number) + 30);
  });

  it('wraps in reading order and aligns lines to the right', () => {
    const result = render('# אבג דהו זח', { direction: 'rtl', wrapWidth: 70 });
    const { runs: lines } = result.state.nodes[0].text;
    expect(lines.map((r) => [r.text, r.x])).toEqual([
      ['אבג דהו', 0],
      ['זח', 50],
    ]);
    expect(lines[1].y).toBeGreaterThan(lines[0].y);
  });

  it('starts over after a line break', () => {
    const { runs: lines } = render('- r\n  - אב  \n    12').state.nodes.at(-1)!.text;
    expect(lines.map((r) => [r.text, r.direction])).toEqual([
      ['אב', 'rtl'],
      ['12', undefined],
    ]);
  });

  it('gives a link one area per visible piece', () => {
    // The link starts in Latin and ends in Hebrew, so text after it lands in between.
    const links = ofKind(rootPrimitives('# [ab גד](https://a.b) הו'), 'link');
    expect(links.map(({ rect }) => [rect.x, rect.width])).toEqual([
      [0, 30],
      [60, 20],
    ]);
  });

  it('puts checkboxes on the right and note dots on the left', () => {
    const { nodes } = render('# r\n- [x] אב\n\n  note', { direction: 'rtl' }).state;
    const { primitives, runs: text } = nodes.at(-1)!.text;
    const rects = ofKind(primitives, 'rect');
    const box = rects.find((r) => r.stroke)!;
    const dot = rects.find((r) => !r.stroke)!;
    expect(box.x).toBeGreaterThan(text[0].x + text[0].width!);
    expect(dot.x + dot.w).toBeLessThan(text[0].x);
  });
});

describe('SVG', () => {
  it('anchors right-to-left runs on their left end, in elements of their own', () => {
    const svg = primitivesToSVG(rootPrimitives('# ab אב **גד**'));
    expect(svg.match(/<text/g)).toHaveLength(3);
    expect(svg.match(/direction="rtl" text-anchor="end"/g)).toHaveLength(2);
  });
});

describe('direction option', () => {
  it('is read from Markdown options', () => {
    expect(resolveRenderOptions({}, { direction: 'rtl' }).options.direction).toBe('rtl');
    const invalid = resolveRenderOptions({}, { direction: 'up' });
    expect(invalid.options.direction).toBeUndefined();
    expect(invalid.warnings).toEqual(['`direction` must be one of `ltr`, `rtl`']);
  });
});
