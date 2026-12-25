import {
  expandRect,
  isSafeCSSValue,
  type Primitive,
  type Rect,
  type TextPrimitive,
  type TextRun,
  type Theme,
} from '@markmap/core';
import type { RenderResult } from './render';

export interface SVGStringOptions {
  /** Space around the drawing, in px. */
  padding?: number;
  /** Fill the background with `--mm-bg`. */
  background?: boolean;
  /** Which tokens to use. Defaults to `light`. */
  colorScheme?: ColorScheme;
}

/** `auto` follows the reader's `prefers-color-scheme`. */
export type ColorScheme = 'light' | 'dark' | 'auto';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** XML 1.0 forbids these even as character references, and a viewer rejects the whole file. */
const INVALID_XML_CHAR = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

/** Replace characters XML forbids. Do it before measuring, as U+FFFD has a width of its own. */
export function replaceInvalidXmlChars(value: string): string {
  return value.replace(INVALID_XML_CHAR, '\uFFFD');
}

export function escapeXml(value: string): string {
  return replaceInvalidXmlChars(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

const num = (value: number) => String(Math.round(value * 100) / 100);

function attrs(values: Record<string, string | number | undefined>): string {
  let result = '';
  for (const [name, value] of Object.entries(values)) {
    if (value == null || value === '') continue;
    result += ` ${name}="${escapeXml(typeof value === 'number' ? num(value) : value)}"`;
  }
  return result;
}

function style(values: Record<string, string | number | undefined>): string | undefined {
  const parts = Object.entries(values)
    .filter(([, value]) => value != null)
    .map(([name, value]) => `${name}:${typeof value === 'number' ? num(value) : value}`);
  return parts.length ? parts.join(';') : undefined;
}

/** Paints live in `style`, because `var()` is not reliable in presentation attributes. */
function paint(p: { fill?: string; stroke?: string; strokeWidth?: number }) {
  return style({
    fill: p.fill ?? 'none',
    stroke: p.stroke,
    'stroke-width': p.stroke ? p.strokeWidth : undefined,
  });
}

function runToSVG(run: TextRun): string {
  const { font } = run;
  return `<tspan${attrs({
    x: run.x,
    y: run.y,
    style: style({
      'font-family': font.family,
      'font-size': `${num(font.size)}px`,
      'font-weight': font.weight,
      'font-style': font.style === 'italic' ? 'italic' : undefined,
      fill: run.fill,
    }),
  })}>${escapeXml(run.text)}</tspan>`;
}

function textToSVG({ x, y, runs }: TextPrimitive): string {
  const text = (items: TextRun[], rtl = false) =>
    `<text${attrs({
      transform: `translate(${num(x)} ${num(y)})`,
      // Right-to-left text ends on the left, where `x` is.
      direction: rtl ? 'rtl' : undefined,
      'text-anchor': rtl ? 'end' : undefined,
      'xml:space': 'preserve',
    })}>${items.map(runToSVG).join('')}</text>`;
  // Viewers reorder the text of an element as a whole, so placed runs need one each.
  return runs.some((run) => run.direction === 'rtl')
    ? runs.map((run) => text([run], run.direction === 'rtl')).join('')
    : text(runs);
}

export interface PrimitivesToSVGOptions {
  /** Emit hit areas for view actions. Off for exports. */
  interactive?: boolean;
}

/** Markup per primitive list, so unchanged content is not serialized on every frame. */
const markupCache = {
  plain: new WeakMap<Primitive[], string>(),
  interactive: new WeakMap<Primitive[], string>(),
};

/**
 * Serialize primitives as SVG markup. Primitive lists are treated as immutable: the
 * markup of each list is cached, which makes redrawing animation frames cheap.
 */
export function primitivesToSVG(
  primitives: Primitive[],
  options: PrimitivesToSVGOptions = {},
): string {
  const cache = options.interactive ? markupCache.interactive : markupCache.plain;
  let out = cache.get(primitives);
  if (out == null) {
    out = serialize(primitives, options);
    cache.set(primitives, out);
  }
  return out;
}

function serialize(primitives: Primitive[], options: PrimitivesToSVGOptions): string {
  let out = '';
  for (const p of primitives) {
    if (p.backends && !p.backends.includes('svg')) continue;
    switch (p.kind) {
      case 'group': {
        const content = primitivesToSVG(p.children, options);
        out += `<g${attrs({
          transform: p.transform && `matrix(${p.transform.map(num).join(' ')})`,
          opacity: p.opacity,
          'data-node-id': p.nodeId,
        })}>${p.clip ? clipped(content, p.clip) : content}</g>`;
        break;
      }
      case 'rect':
        out += `<rect${attrs({ x: p.x, y: p.y, width: p.w, height: p.h, rx: p.r, style: paint(p) })}/>`;
        break;
      case 'path':
        out += `<path${attrs({ d: p.d, style: paint(p) })}/>`;
        break;
      case 'text':
        out += textToSVG(p);
        break;
      case 'image':
        out += `<image${attrs({ x: p.x, y: p.y, width: p.w, height: p.h, href: p.src })}/>`;
        break;
      case 'link':
        out += `<a${attrs({ href: p.href, target: '_blank' })}><rect${attrs({
          x: p.rect.x,
          y: p.rect.y,
          width: p.rect.width,
          height: p.rect.height,
          style: 'fill:transparent',
        })}/></a>`;
        break;
      case 'custom':
        out += p.svg?.() ?? '';
        break;
      case 'hit':
        if (options.interactive) {
          out += `<rect${attrs({
            x: p.rect.x,
            y: p.rect.y,
            width: p.rect.width,
            height: p.rect.height,
            'data-action': p.action,
            style: 'fill:transparent;cursor:pointer',
          })}/>`;
        }
        break;
      case 'overlay':
        break;
    }
  }
  return out;
}

/** A nested `<svg>` hides what overflows it, without needing an id like `<clipPath>`. */
function clipped(content: string, { x, y, width, height }: Rect): string {
  const viewBox = [x, y, width, height].map(num).join(' ');
  return `<svg${attrs({ x, y, width, height, viewBox })}>${content}</svg>`;
}

/** Theme tokens as CSS custom property declarations. */
export function tokensToCSS(theme: Theme | Record<string, string>): string {
  const tokens = isTheme(theme) ? theme.tokens : theme;
  return Object.entries(tokens)
    .filter(([name, value]) => /^[\w-]+$/.test(name) && isSafeCSSValue(value))
    .map(([name, value]) => `--${name}:${value};`)
    .join('');
}

const isTheme = (value: Theme | Record<string, string>): value is Theme =>
  typeof value.tokens === 'object';

/**
 * Rules that set a theme's tokens on `selector`. Dark tokens override light ones for
 * `dark`, and inside a `prefers-color-scheme: dark` query for `auto`.
 */
export function themeCSS(theme: Theme, colorScheme: ColorScheme = 'light', selector = '.markmap') {
  const light = `${selector}{${tokensToCSS(theme.tokens)}}`;
  if (!theme.darkTokens || colorScheme === 'light') return light;
  const dark = `${selector}{${tokensToCSS(theme.darkTokens)}}`;
  return colorScheme === 'dark'
    ? light + dark
    : `${light}@media (prefers-color-scheme: dark){${dark}}`;
}

/** A standalone SVG document. Theme tokens are embedded so user CSS can still override them. */
export function toSVGString(result: RenderResult, options: SVGStringOptions = {}): string {
  const { padding = 20, background = true, colorScheme } = options;
  const box: Rect = expandRect(result.bounds, padding);
  const viewBox = [box.x, box.y, box.width, box.height].map(num).join(' ');
  const css = themeCSS(result.theme, colorScheme);
  const bg = background
    ? `<rect${attrs({ x: box.x, y: box.y, width: box.width, height: box.height, style: 'fill:var(--mm-bg)' })}/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="markmap"${attrs({
    width: box.width,
    height: box.height,
    viewBox,
    // Inlined in a right-to-left page, labels would otherwise inherit its direction.
    direction: 'ltr',
  })}><style>${css}</style>${bg}${primitivesToSVG(result.primitives)}</svg>`;
}
