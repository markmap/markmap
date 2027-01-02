import type {
  AtomRenderer,
  AtomSize,
  ContentPlugin,
  Decoration,
  Direction,
  Inline,
  InlineContext,
  InlineStyler,
  Primitive,
  Size,
  TextRun,
  TextAlign,
  TextStyle,
} from '@markmap/core';
import { bidiLevels, hasRtl, OBJECT, visualOrder } from './bidi';
import { splitGraphemes, splitWords } from './segment';
import { replaceInvalidXmlChars } from './svg';

export interface TextLayout extends Size {
  /** Backgrounds, text, strike lines, atoms and link areas, in text coordinates. */
  primitives: Primitive[];
  runs: TextRun[];
  lines: number;
}

export interface TextLayoutOptions {
  style: TextStyle;
  /** Wrap lines longer than this, in px. `0` or less disables wrapping. */
  wrapWidth?: number;
  plugins: readonly ContentPlugin[];
  ctx: InlineContext;
  /** Alignment of lines within the widest one. Defaults to `start`. */
  align?: TextAlign;
}

/** A decorated or isolated inline node; items inside it share the same span object. */
interface Span {
  decoration: Decoration;
  /** Set when the content has its own direction, apart from the text around it. */
  direction?: Direction;
  style: TextStyle;
}

interface ItemBase {
  style: TextStyle;
  spans: readonly Span[];
  width: number;
}

type Item =
  /** `alt` is set on an image's alt text, which lines may break around like an atom. */
  | (ItemBase & { kind: 'text'; text: string; alt?: boolean })
  /** Padding inside a decorated span. */
  | (ItemBase & { kind: 'pad'; side: 'start' | 'end' })
  | (ItemBase & { kind: 'atom'; inline: Inline; renderer: AtomRenderer; size: AtomSize })
  | (ItemBase & { kind: 'newline' });

/** Items with no break opportunity inside. */
interface Unit {
  items: Item[];
  width: number;
  space: boolean;
  newline: boolean;
}

interface Registry {
  styles: Map<string, InlineStyler>;
  atoms: Map<string, AtomRenderer>;
}

function registry(plugins: readonly ContentPlugin[]): Registry {
  const styles = new Map<string, InlineStyler>();
  const atoms = new Map<string, AtomRenderer>();
  for (const plugin of plugins) {
    for (const [type, fn] of Object.entries(plugin.styles ?? {}))
      styles.set(type, fn as InlineStyler);
    for (const [type, fn] of Object.entries(plugin.atoms ?? {}))
      atoms.set(type, fn as AtomRenderer);
  }
  return { styles, atoms };
}

/** Apply plugin transforms to a node's content, in plugin order. */
export function transformContent(plugins: readonly ContentPlugin[], ctx: InlineContext): Inline[] {
  let content = ctx.node.content;
  for (const plugin of plugins) if (plugin.transform) content = plugin.transform(content, ctx.node);
  return content;
}

/** Turn inline content into styled items. Unknown containers pass their children through. */
function flatten(
  content: readonly Inline[],
  base: TextStyle,
  reg: Registry,
  ctx: InlineContext,
): Item[] {
  const items: Item[] = [];
  const text = (value: string, style: TextStyle, spans: readonly Span[], alt?: boolean) => {
    // Soft line breaks are spaces; only `break` nodes end a line.
    const line = value.replace(/\s*\n\s*/g, ' ');
    if (line) items.push({ kind: 'text', text: line, alt, style, spans, width: 0 });
  };
  const visit = (nodes: readonly Inline[], style: TextStyle, spans: readonly Span[]) => {
    for (const node of nodes) {
      const atom = reg.atoms.get(node.type);
      const size = atom?.measure(node, style, ctx);
      if (atom && size) {
        items.push({
          kind: 'atom',
          inline: node,
          renderer: atom,
          size,
          style,
          spans,
          width: size.width,
        });
        continue;
      }
      if (node.type === 'break') {
        items.push({ kind: 'newline', style, spans, width: 0 });
        continue;
      }
      const styler = reg.styles.get(node.type);
      if (styler) {
        const result = styler(node, style, ctx);
        const inner: TextStyle = {
          font: { ...style.font, ...result.font },
          fill: result.fill ?? style.fill,
        };
        const { decoration, direction } = result;
        const span = (decoration || direction) && {
          decoration: decoration ?? {},
          direction,
          style: inner,
        };
        const innerSpans = span ? [...spans, span] : spans;
        const padding = decoration?.padding ?? 0;
        const pad = { kind: 'pad', style: inner, spans: innerSpans, width: padding } as const;
        if (padding) items.push({ ...pad, side: 'start' });
        if ('value' in node) text(node.value, inner, innerSpans);
        else if ('children' in node) visit(node.children as Inline[], inner, innerSpans);
        if (padding) items.push({ ...pad, side: 'end' });
      } else if (node.type === 'image') text(node.alt ?? '', style, spans, true);
      else if ('value' in node) text(node.value, style, spans);
      else if ('children' in node) visit(node.children as Inline[], style, spans);
    }
  };
  visit(content, base, []);
  return items;
}

const CJK = /[⺀-鿿가-힣豈-﫿＀-￯]/u;
/** No-break spaces, which keep the text on both sides on the same line. */
const NO_BREAK_SPACE = /^[\u00a0\u2007\u202f]/;
/** Characters that must not start a line. */
const NO_BREAK_BEFORE = /^[\p{Pe}\p{Pf}\p{Po}、。，！？\u00a0\u2007\u202f]/u;
/** Opening brackets and quotes, which must not end a line. */
const NO_BREAK_AFTER = /[\p{Ps}\p{Pi}]$/u;

function addItem(unit: Unit, item: Item) {
  unit.items.push(item);
  unit.width += item.width;
}

/** Group items into unbreakable units, using word boundaries and CJK rules. */
function toUnits(items: Item[], ctx: InlineContext): Unit[] {
  const units: Unit[] = [];
  let current: Unit | undefined;
  let startPads: Item[] = [];
  let prevSpace = true;
  let prevAtom = false;
  let prevText = '';
  /** Whether an opening bracket or quote holds on to what comes next. */
  const stuck = () => !prevAtom && NO_BREAK_AFTER.test(prevText);
  const start = (space: boolean) => {
    current = { items: [], width: 0, space, newline: false };
    units.push(current);
    return current;
  };
  const addStartPads = (unit: Unit) => {
    for (const pad of startPads) addItem(unit, pad);
    startPads = [];
  };

  for (const item of items) {
    if (item.kind === 'newline') {
      units.push({ items: [], width: 0, space: false, newline: true });
      current = undefined;
      prevSpace = true;
      prevAtom = false;
      continue;
    }
    if (item.kind === 'atom') {
      const unit = current && stuck() ? current : start(false);
      addStartPads(unit);
      addItem(unit, item);
      prevSpace = false;
      prevAtom = true;
      continue;
    }
    if (item.kind === 'pad') {
      if (item.side === 'start') {
        startPads.push(item);
        continue;
      }
      const unit = !current || startPads.length ? start(false) : current;
      addStartPads(unit);
      addItem(unit, item);
      unit.space = false;
      continue;
    }
    if (item.alt) prevAtom = true;
    for (const segment of splitWords(item.text)) {
      const blank = /^\s+$/.test(segment);
      const space = blank && !NO_BREAK_SPACE.test(segment);
      const breakable =
        space ||
        prevSpace ||
        ((prevAtom ||
          (CJK.test(segment[0]) && !NO_BREAK_SPACE.test(prevText)) ||
          CJK.test(prevText.at(-1) ?? '')) &&
          !stuck() &&
          !NO_BREAK_BEFORE.test(segment));
      const value = blank ? ' ' : replaceInvalidXmlChars(segment);
      const unit =
        !current || breakable || current.space ? start(space && !startPads.length) : current;
      addStartPads(unit);
      const width = ctx.measurer.measure(value, item.style.font);
      const last = unit.items.at(-1);
      if (last?.kind === 'text' && last.style === item.style && last.spans === item.spans) {
        last.text += value;
        last.width += width;
      } else unit.items.push({ ...item, text: value, width });
      unit.width += width;
      prevSpace = space;
      prevAtom = false;
      prevText = segment;
    }
    if (item.alt) prevAtom = true;
  }
  return units;
}

/** Split an oversized unit, preserving padding and punctuation pairs when they fit. */
function splitUnit(unit: Unit, ctx: InlineContext, wrapWidth: number): Unit[] {
  const result: Unit[] = [];
  let afterStartPad = false;
  const add = (item: Item) => {
    const side = item.kind === 'pad' ? item.side : undefined;
    if (!result.length || !(afterStartPad || side === 'end'))
      result.push({ items: [], width: 0, space: false, newline: false });
    addItem(result.at(-1)!, item);
    afterStartPad = side === 'start';
  };
  for (const item of unit.items) {
    if (item.kind !== 'text') {
      add(item);
      continue;
    }
    for (const segment of splitGraphemes(item.text)) {
      const width = ctx.measurer.measure(segment, item.style.font);
      add({ ...item, text: segment, width });
    }
  }
  const parts: Unit[] = [];
  for (const part of result) {
    const previous = parts.at(-1);
    const before = previous?.items.at(-1);
    const after = part.items[0];
    if (
      previous &&
      before?.kind === 'text' &&
      after?.kind === 'text' &&
      !/^\s+$/.test(before.text) &&
      !/^\s+$/.test(after.text) &&
      (NO_BREAK_AFTER.test(before.text) || NO_BREAK_BEFORE.test(after.text)) &&
      previous.width + part.width <= wrapWidth
    ) {
      previous.items.push(...part.items);
      previous.width += part.width;
    } else parts.push(part);
  }
  return parts;
}

/** `hard` lines start after a line break in the content, others where the label wrapped. */
interface Line {
  items: Item[];
  hard: boolean;
}

function breakLines(units: Unit[], wrapWidth: number, ctx: InlineContext): Line[] {
  const lines: Unit[][] = [[]];
  const hard = new Set<Unit[]>();
  let lineWidth = 0;
  const push = (unit: Unit) => {
    const line = lines.at(-1)!;
    if (unit.newline) {
      lines.push([]);
      hard.add(lines.at(-1)!);
      lineWidth = 0;
      return;
    }
    if (unit.space && !line.length) return;
    // Too wide with its punctuation: break after the atom before splitting any text.
    const atom = unit.items.findIndex((item) => item.kind === 'atom');
    const rest = unit.items.findIndex(
      (item, i) => i > atom && !(item.kind === 'pad' && item.side === 'end'),
    );
    if (wrapWidth > 0 && unit.width > wrapWidth && atom >= 0 && rest > 0) {
      const head = unit.items.slice(0, rest);
      const width = head.reduce((sum, item) => sum + item.width, 0);
      push({ ...unit, items: head, width });
      push({ ...unit, items: unit.items.slice(rest), width: unit.width - width });
      return;
    }
    if (wrapWidth > 0 && !unit.space && line.length && lineWidth + unit.width > wrapWidth) {
      while (line.at(-1)?.space) lineWidth -= line.pop()!.width;
      lines.push([]);
      lineWidth = 0;
      if (unit.width > wrapWidth) return void splitUnit(unit, ctx, wrapWidth).forEach(push);
    } else if (wrapWidth > 0 && !line.length && unit.width > wrapWidth) {
      const parts = splitUnit(unit, ctx, wrapWidth);
      if (parts.length > 1) return void parts.forEach(push);
    }
    lines.at(-1)!.push(unit);
    lineWidth += unit.width;
  };
  units.forEach(push);
  for (const line of lines) while (line.at(-1)?.space) line.pop();
  return lines.map((line) => ({
    items: line.flatMap((unit) => unit.items),
    hard: hard.has(line),
  }));
}

/** An item, or part of one, whose text all runs one way. Odd levels run right to left. */
interface Piece {
  item: Item;
  level: number;
}

interface Placed extends Piece {
  x: number;
}

const ISOLATE = { ltr: '\u2066', rtl: '\u2067' };
const POP_ISOLATE = '\u2069';

/** Split the items of each line where the text direction changes, keeping reading order. */
function toPieces(lines: Line[], base: Direction, ctx: InlineContext): Piece[][] {
  const isolated = (item: Item) => item.spans.filter((span) => span.direction);
  const mixed =
    base === 'rtl' ||
    lines.some(({ items }) =>
      items.some(
        (item) =>
          (item.kind === 'text' && hasRtl(item.text)) ||
          isolated(item).some((span) => span.direction === 'rtl'),
      ),
    );
  if (!mixed) return lines.map(({ items }) => items.map((item) => ({ item, level: 0 })));

  // Directions depend on the whole paragraph, so resolve them before looking at lines.
  let text = '';
  let open: Span[] = [];
  const starts = new Map<Item, number>();
  const isolate = (next: Span[]) => {
    let shared = 0;
    while (shared < open.length && open[shared] === next[shared]) shared++;
    text += POP_ISOLATE.repeat(open.length - shared);
    for (const span of next.slice(shared)) text += ISOLATE[span.direction!];
    open = next;
  };
  lines.forEach(({ items, hard }, index) => {
    if (hard) {
      isolate([]);
      text += '\n';
    } else if (index) text += ' ';
    for (const item of items) {
      isolate(isolated(item));
      starts.set(item, text.length);
      text += item.kind === 'text' ? item.text : OBJECT;
    }
  });
  const levels = bidiLevels(text, base);

  return lines.map(({ items }) =>
    items.flatMap((item): Piece[] => {
      const start = starts.get(item)!;
      if (item.kind !== 'text') return [{ item, level: levels[start] }];
      const pieces: Piece[] = [];
      let from = 0;
      for (let to = 1; to <= item.text.length; to++) {
        const level = levels[start + from];
        if (to < item.text.length && levels[start + to] === level) continue;
        const part = item.text.slice(from, to);
        const whole = part.length === item.text.length;
        const width = whole ? item.width : ctx.measurer.measure(part, item.style.font);
        pieces.push({ item: whole ? item : { ...item, text: part, width }, level });
        from = to;
      }
      return pieces;
    }),
  );
}

/** Lay out inline content into runs, decorations and atoms, wrapping at `wrapWidth`. */
export function layoutText(content: readonly Inline[], options: TextLayoutOptions): TextLayout {
  const { style, plugins, ctx } = options;
  const reg = registry(plugins);
  const lines = toPieces(
    breakLines(toUnits(flatten(content, style, reg, ctx), ctx), options.wrapWidth ?? 0, ctx),
    ctx.direction ?? 'ltr',
    ctx,
  );

  const { font } = style;
  const textAscent = (font.lineHeight + font.size * 0.7) / 2;
  const backgrounds: Primitive[] = [];
  const overlays: Primitive[] = [];
  const atoms: Primitive[] = [];
  const links: Primitive[] = [];
  const runs: TextRun[] = [];
  const lineWidths = lines.map((line) => line.reduce((sum, { item }) => sum + item.width, 0));
  const width = Math.max(0, ...lineWidths);
  const alignFactor = { start: 0, center: 0.5, end: 1 }[options.align ?? 'start'];
  let top = 0;

  for (const [index, line] of lines.entries()) {
    /** From left to right. */
    const placed: Placed[] = [];
    let x = (width - lineWidths[index]) * alignFactor;
    for (const piece of visualOrder(line)) {
      placed.push({ ...piece, x });
      x += piece.item.width;
    }

    // Tall atoms push the baseline down and the line taller.
    let ascent = textAscent;
    let descent = font.lineHeight - textAscent;
    for (const { item } of placed) {
      if (item.kind !== 'atom') continue;
      ascent = Math.max(ascent, item.size.baseline);
      descent = Math.max(descent, item.size.height - item.size.baseline);
    }
    const baseline = top + ascent;
    const lineHeight = ascent + descent;

    // Runs go in reading order, which is what selecting and copying text follow.
    const xOf = new Map(placed.map(({ item, x: itemX }) => [item, itemX]));
    let lastLevel: number | undefined;
    for (const { item, level } of line) {
      const itemX = xOf.get(item)!;
      if (item.kind === 'text') {
        const rtl = level % 2 === 1;
        const last = runs.at(-1);
        if (
          last &&
          lastLevel === level &&
          last.font === item.style.font &&
          last.fill === item.style.fill &&
          (rtl ? itemX + item.width === last.x : last.x + (last.width ?? 0) === itemX)
        ) {
          last.text += item.text;
          last.width = (last.width ?? 0) + item.width;
          if (rtl) last.x = itemX;
        } else {
          const run: TextRun = {
            text: item.text,
            x: itemX,
            y: baseline,
            font: item.style.font,
            fill: item.style.fill,
            width: item.width,
          };
          if (rtl) run.direction = 'rtl';
          runs.push(run);
        }
        lastLevel = level;
      } else if (item.kind === 'atom') {
        const box = {
          x: itemX,
          y: baseline - item.size.baseline,
          width: item.size.width,
          height: item.size.height,
        };
        atoms.push(...item.renderer.render(item.inline, box, item.style, ctx));
      }
    }

    // One decoration piece per span per line, covering every item inside the span. Mixed
    // directions can put other text in the middle of a span, which then gets more pieces.
    const extents = new Map<Span, [number, number][]>();
    placed.forEach(({ item, x: x0 }, i) => {
      const x1 = x0 + item.width;
      for (const span of item.spans) {
        const pieces = extents.get(span);
        if (!pieces) extents.set(span, [[x0, x1]]);
        else if (placed[i - 1].item.spans.includes(span)) pieces.at(-1)![1] = x1;
        else pieces.push([x0, x1]);
      }
    });
    const pieces = [...extents].flatMap(([span, list]) =>
      list.map(([x0, x1]) => ({ span, x0, x1 })),
    );
    for (const { span, x0, x1 } of pieces) {
      const { decoration: d, style: s } = span;
      if (d.background) {
        backgrounds.push({
          kind: 'rect',
          x: x0,
          y: baseline - s.font.size * 0.95,
          w: x1 - x0,
          h: s.font.size * 1.3,
          r: d.radius,
          fill: d.background,
        });
      }
      if (d.strike) {
        const y = baseline - s.font.size * 0.3;
        overlays.push({
          kind: 'path',
          d: `M${x0},${y}H${x1}`,
          stroke: d.strike,
          strokeWidth: Math.max(1, s.font.size / 14),
        });
      }
      if (d.href) {
        links.push({
          kind: 'link',
          href: d.href,
          rect: { x: x0, y: top, width: x1 - x0, height: lineHeight },
        });
      }
    }
    top += lineHeight;
  }

  const primitives: Primitive[] = [
    ...backgrounds,
    ...(runs.length ? [{ kind: 'text' as const, x: 0, y: 0, runs }] : []),
    ...overlays,
    ...atoms,
    ...links,
  ];
  return { primitives, runs, width, height: top, lines: lines.length };
}
