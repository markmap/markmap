import type { Direction } from '@markmap/core';
import bidiFactory from 'bidi-js';

let bidi: ReturnType<typeof bidiFactory> | undefined;

/** Characters from right-to-left scripts, and controls that start right-to-left text. */
const RTL =
  /[\u0590-\u08FF\u200F\u202B\u202E\u2067\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

/** Whether `text` has anything that does not simply run left to right. */
export const hasRtl = (text: string): boolean => RTL.test(text);

/** Stands for an inline box: neutral, so it goes along with the text around it. */
export const OBJECT = '\uFFFC';

/**
 * bidi-js looks at UTF-16 units, so it takes halves of characters past U+FFFF, such as
 * emoji, for left-to-right letters. Swap in characters of the right kind and length.
 */
const toBmp = (text: string) =>
  text.replace(/[\u{10000}-\u{10FFFF}]/gu, (char) => {
    if (RTL.test(char)) return '\u05D0\u05D0';
    return /[\p{L}\p{N}]/u.test(char) ? 'aa' : OBJECT + OBJECT;
  });

/**
 * The embedding level of each UTF-16 unit, from the Unicode Bidirectional Algorithm.
 * Even levels read left to right, odd ones right to left.
 */
export function bidiLevels(text: string, direction: Direction): Uint8Array {
  bidi ??= bidiFactory();
  return bidi.getEmbeddingLevels(toBmp(text), direction).levels;
}

/** Put the pieces of one line, given in reading order, in order from left to right. */
export function visualOrder<T extends { level: number }>(line: readonly T[]): T[] {
  const result = [...line];
  const highest = Math.max(0, ...line.map((piece) => piece.level));
  for (let level = highest; level > 0; level--) {
    for (let i = 0; i < result.length; i++) {
      if (result[i].level < level) continue;
      let end = i;
      while (end < result.length && result[end].level >= level) end++;
      result.splice(i, end - i, ...result.slice(i, end).toReversed());
      i = end;
    }
  }
  return result;
}
