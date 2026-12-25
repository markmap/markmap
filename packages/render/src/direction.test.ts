import type { Primitive } from '@markmap/core';
import { parse } from '@markmap/parse';
import { describe, expect, it } from 'vitest';
import { primitivesToSVG, type RenderOptions, renderTree } from '.';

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

describe('label direction', () => {
  it('orders styled right-to-left text', () => {
    const md = '# אב **גד** הו';
    expect(runs(md)).toEqual([
      ['אב ', 50, 'rtl'],
      ['גד', 30, 'rtl'],
      [' הו', 0, 'rtl'],
    ]);
  });

  it('puts closing punctuation at the end for the base direction', () => {
    expect(runs('# אב!')).toEqual([
      ['אב', 0, 'rtl'],
      ['!', 20, undefined],
    ]);
  });

  it('keeps inline code left to right, with its background around it', () => {
    const md = '# אב `--x` גד';
    const code = runs(md).find(([text]) => text === '--x')!;
    expect(code[2]).toBeUndefined();
    const [background] = ofKind(rootPrimitives(md), 'rect');
    expect(background.x).toBeLessThan(code[1] as number);
    expect(background.x + background.w).toBeGreaterThan((code[1] as number) + 30);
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
});

describe('SVG', () => {
  it('anchors right-to-left runs on their left end, in elements of their own', () => {
    const svg = primitivesToSVG(rootPrimitives('# ab אב **גד**'));
    expect(svg.match(/<text/g)).toHaveLength(3);
    expect(svg.match(/direction="rtl" text-anchor="end"/g)).toHaveLength(2);
  });
});
