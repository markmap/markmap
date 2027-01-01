import type { MarkmapNode } from '@markmap/core';
import type { Root } from 'mdast';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { type PluggableList, unified } from 'unified';
import { parse as parseYaml } from 'yaml';
import { remarkHtmlImages } from './html-image';
import { remarkLineBreaks } from './line-break';
import { remarkMark } from './mark';
import { remarkResolveReferences } from './plugins';
import { toTree } from './to-tree';

export interface ParseOptions {
  /** Extra unified plugins, applied after the built-in ones (gfm, frontmatter, highlight, references). */
  plugins?: PluggableList;
}

export interface ParseResult {
  root: MarkmapNode;
  /** Parsed YAML frontmatter. Markmap options live under `markmap`; validate them with the theme in use. */
  frontmatter: Record<string, unknown>;
  /** Whether GFM was applied. It is skipped when the browser cannot run it, see `parseMdast`. */
  gfm: boolean;
}

export function parse(markdown: string, options: ParseOptions = {}): ParseResult {
  const { mdast, gfm } = parseMdast(markdown, options.plugins ?? []);
  const { frontmatter, title } = readFrontmatter(mdast);
  return { root: toTree(mdast, { title }), frontmatter, gfm };
}

/**
 * GFM depends on the most third-party code, and old browsers reject syntax it may use, like
 * regex lookbehind before Safari 16.4. A map without GFM is better than no map at all.
 */
function parseMdast(
  markdown: string,
  plugins: PluggableList,
  gfm = true,
): { mdast: Root; gfm: boolean } {
  const processor = unified()
    .use(remarkParse)
    .use(gfm ? [remarkGfm] : [])
    .use(remarkFrontmatter, ['yaml'])
    .use(remarkHtmlImages)
    .use(remarkLineBreaks)
    .use(remarkMark)
    .use(remarkResolveReferences)
    .use(plugins);
  try {
    return { mdast: processor.runSync(processor.parse(markdown)) as Root, gfm };
  } catch (error) {
    if (!gfm || !(error instanceof SyntaxError)) throw error;
    return parseMdast(markdown, plugins, false);
  }
}

function readFrontmatter(mdast: Root): { frontmatter: Record<string, unknown>; title?: string } {
  const node = mdast.children.find((child) => child.type === 'yaml');
  if (!node) return { frontmatter: {} };
  try {
    const data: unknown = parseYaml(node.value);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { frontmatter: {} };
    const frontmatter = data as Record<string, unknown>;
    return { frontmatter, title: readTitle(frontmatter.title, node.value) };
  } catch {
    return { frontmatter: {} };
  }
}

/** YAML reads `title: 2026` or `title: 1.10` as a number. Show it as it was written. */
function readTitle(value: unknown, yaml: string): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value !== 'number' && typeof value !== 'boolean') return undefined;
  // In the failsafe schema every scalar is a string.
  return (parseYaml(yaml, { schema: 'failsafe' }) as { title: string }).title;
}
