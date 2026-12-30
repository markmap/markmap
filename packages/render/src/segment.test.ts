import type { Inline, MarkmapNode } from '@markmap/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { splitGraphemes, splitGraphemesFallback, splitWordsFallback } from './segment';

describe('splitWordsFallback', () => {
  it('loses no text', () => {
    for (const value of ['', ' a\tb\n', '😀 é\u0301 한글ｶﾞ', '\ud800x'])
      expect(splitWordsFallback(value).join('')).toBe(value);
  });
});

describe('splitGraphemesFallback', () => {
  it('matches Intl.Segmenter', () => {
    for (const value of ['', 'abc', 'e\u0301a', '👨‍👩‍👧x', '👍🏽!', '🇫🇷🇯🇵', '❤️1️⃣', '中文'])
      expect(splitGraphemesFallback(value)).toEqual(splitGraphemes(value));
  });
});

describe('without Intl.Segmenter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('loads and wraps text the same', async () => {
    const node: MarkmapNode = {
      id: 'n',
      type: 'listItem',
      content: [],
      notes: [],
      data: {},
      children: [],
    };
    const render = async (content: Inline[]) => {
      vi.resetModules();
      const { classicTheme, defaultContentPlugins, layoutText } = await import('.');
      const measurer = { measure: (text: string) => [...text].length * 10 };
      const font = {
        family: 'sans-serif',
        size: 10,
        weight: 400,
        style: 'normal',
        lineHeight: 12,
      } as const;
      return layoutText(content, {
        style: { font, fill: 'black' },
        plugins: defaultContentPlugins,
        ctx: { theme: classicTheme, measurer, node },
        wrapWidth: 80,
      });
    };
    const values = [
      'The quick-brown fox, (it) jumps',
      'a\u00a0b  c d\u00a0e f',
      'averyveryverylongword 👨‍👩‍👧👍🏽',
      'use 中文。then, more',
    ];
    const content = values.map((value): Inline[] => [
      { type: 'text', value },
      { type: 'inlineCode', value: 'x y' },
      { type: 'text', value: ', end' },
    ]);
    const expected = [];
    for (const item of content) expected.push(await render(item));
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    for (const [i, item] of content.entries()) expect(await render(item)).toEqual(expected[i]);
  });
});
