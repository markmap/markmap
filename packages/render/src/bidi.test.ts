import { describe, expect, it } from 'vitest';
import { bidiLevels, hasRtl, visualOrder } from './bidi';

const levels = (text: string, direction: 'ltr' | 'rtl') => [...bidiLevels(text, direction)];
const order = (...line: number[]) =>
  visualOrder(line.map((level, index) => ({ level, index }))).map(({ index }) => index);

describe('hasRtl', () => {
  it.each([
    ['hello 123 😀 中文', false],
    ['مرحبا', true],
    ['abc שלום', true],
    ['\u{1E900}', true],
  ])('%s', (text, expected) => expect(hasRtl(text)).toBe(expected));
});

describe('bidiLevels', () => {
  it('gives trailing punctuation the base direction', () => {
    expect(levels('אב!', 'ltr')).toEqual([1, 1, 0]);
    expect(levels('אב!', 'rtl')).toEqual([1, 1, 1]);
    expect(levels('ab!', 'rtl')).toEqual([2, 2, 1]);
  });

  it('treats emoji as neutral and other characters past U+FFFF by their script', () => {
    expect(levels('א😀ב', 'ltr')).toEqual([1, 1, 1, 1]);
    expect(levels('\u{1E900}', 'ltr')).toEqual([1, 1]);
    expect(levels('𠀀', 'rtl')).toEqual([2, 2]);
  });
});

describe('visualOrder', () => {
  it('reverses each run of levels, from the highest down', () => {
    expect(order()).toEqual([]);
    expect(order(0, 0, 0)).toEqual([0, 1, 2]);
    expect(order(1, 1, 1)).toEqual([2, 1, 0]);
    expect(order(0, 1, 1, 0)).toEqual([0, 2, 1, 3]);
    expect(order(1, 2, 2, 1)).toEqual([3, 1, 2, 0]);
  });
});
