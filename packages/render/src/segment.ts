type Split = (text: string) => string[];

const CJK = '\\u2e80-\\u9fff\\uac00-\\ud7a3\\uf900-\\ufaff\\uff00-\\uffef';
const NO_BREAK = '\\u00a0\\u2007\\u202f';

/**
 * Runs of spaces, single no-break spaces, single CJK characters, and whatever is between them.
 * Without a dictionary, lines may break inside CJK words, but Latin text wraps the same.
 */
const WORDS = new RegExp(`[^\\S${NO_BREAK}]+|[${NO_BREAK}]|[${CJK}]\\p{M}*|[^\\s${CJK}]+`, 'gu');
/** Flags, or a character with its marks and skin tone and what zero-width joiners add to it. */
const GRAPHEMES = /\p{RI}\p{RI}|.(?:\p{M}|\p{EMod}|\u200d.)*/gsu;

export const splitWordsFallback: Split = (text) => text.match(WORDS) ?? [];
export const splitGraphemesFallback: Split = (text) => text.match(GRAPHEMES) ?? [];

/** Firefox before 125 has no `Intl.Segmenter`, and calling it there would keep the module from loading. */
function createSplit(granularity: 'word' | 'grapheme', fallback: Split): Split {
  if (typeof Intl === 'undefined' || !Intl.Segmenter) return fallback;
  const segmenter = new Intl.Segmenter(undefined, { granularity });
  return (text) => Array.from(segmenter.segment(text), ({ segment }) => segment);
}

export const splitWords = /* @__PURE__ */ createSplit('word', splitWordsFallback);
export const splitGraphemes = /* @__PURE__ */ createSplit('grapheme', splitGraphemesFallback);
