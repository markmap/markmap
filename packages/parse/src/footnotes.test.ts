import type { MarkmapNode } from '@markmap/core';
import { describe, expect, it } from 'vitest';
import { parse } from '.';

const text = (value: unknown): string => {
  const node = value as { value?: string; children?: unknown[] };
  return node.value ?? (node.children ?? []).map(text).join('');
};
const notesOf = (node: MarkmapNode) => node.notes.map((a) => [a.block.type, text(a.block)]);

describe('footnotes', () => {
  it('go to the node whose notes refer to them', () => {
    const { root } = parse('# R\n\n## A\n\nText[^1].\n\n## B\n\nMore.\n\n[^1]: Footnote.');
    const [a, b] = root.children;
    expect(notesOf(a)).toEqual([
      ['paragraph', 'Text.'],
      ['footnoteDefinition', 'Footnote.'],
    ]);
    expect(notesOf(b)).toEqual([['paragraph', 'More.']]);
  });

  it('become plain notes when a label refers to them', () => {
    const { root } = parse('# R\n\n- a[^x]\n- **b[^x]**\n- c\n\n[^x]: One.\n\n    Two.');
    const notes = [
      ['paragraph', 'One.'],
      ['paragraph', 'Two.'],
    ];
    expect(root.children.map(notesOf)).toEqual([notes, notes, []]);
    expect(notesOf(root)).toEqual([]);
  });

  it('leave no empty note behind', () => {
    const { root } = parse('# R\n\n- a[^1]\n\n[^1]: <!-- comment -->');
    expect(notesOf(root.children[0])).toEqual([]);
  });

  it('bring the footnotes they refer to, once', () => {
    const { root } = parse('- a\n\n  Text[^1][^1].\n\n[^1]: One[^2].\n\n[^2]: Two[^1].');
    expect(notesOf(root.children[0])).toEqual([
      ['paragraph', 'Text.'],
      ['footnoteDefinition', 'One.'],
      ['footnoteDefinition', 'Two.'],
    ]);
  });

  it('are dropped when nothing refers to them', () => {
    const { root } = parse('# R\n\n- a\n\n[^1]: Unused.');
    expect(notesOf(root)).toEqual([]);
    expect(notesOf(root.children[0])).toEqual([]);
  });
});
