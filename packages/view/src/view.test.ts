// @vitest-environment happy-dom
import { type MarkmapNode, type Primitive, toPlainText } from '@markmap/core';
import { parse } from '@markmap/parse';
import { approximateMeasurer, createImageContent } from '@markmap/render';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type Gestures,
  interpolateZoom,
  Markmap,
  resolveViewOptions,
  SvgDomBackend,
  type ViewBackend,
} from '.';
import { select } from 'd3-selection';
import { zoomIdentity } from 'd3-zoom';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvg(width = 800, height = 600): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.getBoundingClientRect = () => ({ x: 0, y: 0, width, height }) as DOMRect;
  document.body.append(svg);
  return svg;
}

const group = (key: string, x: number, label = key): Primitive => ({
  kind: 'group',
  key,
  nodeId: key,
  transform: [1, 0, 0, 1, x, 0],
  children: [{ kind: 'path', d: `M0,0H${label.length}`, stroke: 'red' }],
});

const visibleIds = (mm: Markmap) => mm.result!.layout.nodes.map((n) => n.node.id);
const labels = (mm: Markmap) => mm.result!.layout.nodes.map((n) => toPlainText(n.node.content));

afterEach(() => {
  document.body.innerHTML = '';
});

describe('SvgDomBackend', () => {
  it('creates one element per keyed group', () => {
    const backend = new SvgDomBackend(createSvg());
    backend.draw([group('a', 0), group('b', 10)]);
    const children = [...backend.root.children];
    expect(children.map((el) => el.getAttribute('data-key'))).toEqual(['a', 'b']);
    expect(children[1].getAttribute('transform')).toBe('matrix(1 0 0 1 10 0)');
    expect(children[0].querySelector('path')?.getAttribute('d')).toBe('M0,0H1');
  });

  it('keeps elements across draws and only rewrites changed content', () => {
    const backend = new SvgDomBackend(createSvg());
    backend.draw([group('a', 0), group('b', 10)]);
    const a = backend.get('a')!;
    const path = a.querySelector('path');
    backend.draw([group('a', 5), group('b', 10, 'bbb')]);
    expect(backend.get('a')).toBe(a);
    expect(a.getAttribute('transform')).toBe('matrix(1 0 0 1 5 0)');
    expect(a.querySelector('path')).toBe(path);
    expect(backend.get('b')!.querySelector('path')?.getAttribute('d')).toBe('M0,0H3');
  });

  it('removes missing groups and follows the new order', () => {
    const backend = new SvgDomBackend(createSvg());
    backend.draw([group('a', 0), group('b', 0), group('c', 0)]);
    backend.draw([group('c', 0), group('a', 0)]);
    expect([...backend.root.children].map((el) => el.getAttribute('data-key'))).toEqual(['c', 'a']);
    expect(backend.get('b')).toBeUndefined();
  });

  it('clips top-level groups in their own coordinates', () => {
    const backend = new SvgDomBackend(createSvg());
    backend.draw([{ ...group('a', 10), clip: { x: 0, y: 0, width: 5, height: 5 } } as Primitive]);
    const el = backend.get('a')!;
    expect(el.getAttribute('transform')).toBe('matrix(1 0 0 1 10 0)');
    expect(el.querySelector('g')?.getAttribute('transform')).toBeNull();
    expect(el.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 5 5');
  });

  it('skips primitives for other backends', () => {
    const backend = new SvgDomBackend(createSvg());
    backend.draw([{ ...group('a', 0), backends: ['canvas'] }]);
    expect(backend.root.children).toHaveLength(0);
  });
});

describe('Markmap', () => {
  const md = '# Root\n\n## A\n\n- a1\n- a2\n  - a2x\n\n## B\n\n- b1';
  const create = (options = {}) =>
    Markmap.create(createSvg(), parse(md).root, {
      measurer: approximateMeasurer,
      duration: 0,
      ...options,
    });

  it('draws every node and edge with theme tokens', () => {
    const mm = create();
    expect(mm.element.classList.contains('markmap')).toBe(true);
    expect(mm.element.querySelector('style')?.textContent).toContain('--mm-branch-0:');
    expect(mm.element.querySelectorAll('[data-key^="node:"]')).toHaveLength(7);
    expect(mm.element.querySelectorAll('[data-key^="edge:"]')).toHaveLength(6);
  });

  it('fits the drawing into the SVG', () => {
    const mm = create();
    const { bounds } = mm.result!;
    const t = mm.transform;
    const [x0, y0] = t.apply([bounds.x, bounds.y]);
    const [x1, y1] = t.apply([bounds.x + bounds.width, bounds.y + bounds.height]);
    expect(x0).toBeGreaterThanOrEqual(19.9);
    expect(y0).toBeGreaterThanOrEqual(19.9);
    expect(x1).toBeLessThanOrEqual(780.1);
    expect(y1).toBeLessThanOrEqual(580.1);
    // Centered on at least one axis, touching the padding on the other.
    expect(Math.abs(x0 - (800 - x1)) < 0.1 || Math.abs(y0 - (600 - y1)) < 0.1).toBe(true);
  });

  it('folds and unfolds, keeping the node in place', () => {
    const mm = create();
    const a = mm.result!.layout.nodes[1];
    const screenBefore = mm.transform.apply([a.rect.x, a.rect.y]);
    mm.toggle(a.node.id);
    expect(visibleIds(mm)).toHaveLength(4);
    expect(mm.foldedIds.has(a.node.id)).toBe(true);
    const rect = mm.result!.layout.byId.get(a.node.id)!.rect;
    const screenAfter = mm.transform.apply([rect.x, rect.y]);
    expect(screenAfter[0]).toBeCloseTo(screenBefore[0]);
    expect(screenAfter[1]).toBeCloseTo(screenBefore[1]);
    mm.toggle(a.node.id);
    expect(visibleIds(mm)).toHaveLength(7);
  });

  it('hit-tests fold anchors', () => {
    const mm = create();
    const a = mm.result!.layout.nodes[1];
    const anchor = mm.theme.node.anchor(a.rect, 'right', {
      depth: a.depth,
      path: [],
      hasChildren: true,
      folded: false,
      direction: 'right',
    });
    expect(mm.hitAt(anchor.x + 3, anchor.y - 3)).toEqual({ kind: 'toggle', nodeId: a.node.id });
    expect(mm.hitAt(a.rect.x, a.rect.y)).toEqual({ kind: 'node', nodeId: a.node.id });
    expect(mm.hitAt(a.rect.x - 1000, a.rect.y)).toBeUndefined();
  });

  it('applies the initial expand level to new nodes only', () => {
    const mm = create({ foldLevel: 1 });
    expect(visibleIds(mm)).toHaveLength(3);
    const a = mm.result!.layout.nodes[1].node.id;
    mm.setFolded(a, false);
    // Re-parsing keeps the user's choice for existing ids.
    mm.setTree(parse(`${md}\n- b2`).root);
    expect(mm.foldedIds.has(a)).toBe(false);
    // Root, A, a1, a2 (folded at depth 2), B (still folded, so b2 stays hidden).
    expect(visibleIds(mm)).toHaveLength(5);
  });

  it('forgets fold state for removed nodes', () => {
    const mm = create();
    const b = mm.result!.layout.nodes.find((n) => toPlainText(n.node.content) === 'B')!;
    mm.toggle(b.node.id);
    mm.setTree(parse('# Root\n\n## A').root);
    expect(mm.foldedIds.size).toBe(0);
  });

  it('defers fit until the SVG has a size', () => {
    const callbacks: ResizeObserverCallback[] = [];
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    try {
      let size = { width: 0, height: 0 };
      const svg = createSvg();
      svg.getBoundingClientRect = () => ({ x: 0, y: 0, ...size }) as DOMRect;
      const mm = Markmap.create(svg, parse(md).root, { measurer: approximateMeasurer });
      expect(mm.transform.k).toBe(1);
      expect(callbacks).toHaveLength(1);
      size = { width: 800, height: 600 };
      callbacks[0]([], {} as ResizeObserver);
      expect(mm.transform.k).not.toBe(1);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it('cleans up on destroy', () => {
    const mm = create();
    mm.destroy();
    expect(mm.element.children).toHaveLength(0);
    expect(mm.element.classList.contains('markmap')).toBe(false);
  });
});

describe('Markmap options', () => {
  const md = '# Root\n\n## A\n\n- a1\n  - a1x\n\n## B\n\n- b1';

  it('folds a node and everything below with foldAll', () => {
    const { root } = parse(
      '# R\n\n## A <!-- markmap: foldAll -->\n\n- a1\n  - a1x\n\n## B\n\n- b1',
    );
    const mm = Markmap.create(createSvg(), root, { measurer: approximateMeasurer });
    const [a] = root.children;
    expect(mm.foldedIds.has(a.id)).toBe(true);
    expect(mm.foldedIds.has(a.children[0].id)).toBe(true);
    mm.toggle(a.id);
    // Children stay folded after the parent opens.
    expect(visibleIds(mm)).toContain(a.children[0].id);
    expect(visibleIds(mm)).not.toContain(a.children[0].children[0].id);
  });

  it('replaces options and redraws', () => {
    const mm = Markmap.create(createSvg(), parse(md).root, {
      measurer: approximateMeasurer,
      wrapWidth: 50,
    });
    mm.setOptions(
      resolveViewOptions({ measurer: approximateMeasurer }, { color: ['#abcdef'], zoom: false })
        .options,
    );
    expect(mm.options.wrapWidth).toBeUndefined();
    expect(mm.options.zoom).toBe(false);
    expect(mm.options.pan).toBe(true);
    expect(mm.element.querySelector('style')?.textContent).toContain('--mm-branch-0:#abcdef;');
    expect(mm.element.innerHTML).not.toContain('--mm-branch-1)');
  });

  it('applies options passed with data', () => {
    const mm = new Markmap(createSvg(), { measurer: approximateMeasurer });
    mm.setTree(parse(md).root, { measurer: approximateMeasurer, foldLevel: 1 });
    expect(visibleIds(mm)).toHaveLength(3);
  });
});

describe('resolveViewOptions', () => {
  it('applies view, render and theme options and reports the rest', () => {
    const { options, warnings } = resolveViewOptions(
      { wrapWidth: 100, zoom: true },
      { zoom: false, foldLevel: 2, wrapWidth: 'x', colorDepth: 1, nope: true },
    );
    expect(options).toMatchObject({ wrapWidth: 100, zoom: false, foldLevel: 2 });
    expect(options.theme?.name).toBe('classic');
    expect(warnings).toEqual(['`wrapWidth` must be a number', 'Unknown option `nope`']);
  });
});

describe('animation', () => {
  const md = '# Root\n\n## A\n\n- a1\n- a2\n\n## B';
  const create = (options = {}) =>
    Markmap.create(createSvg(), parse(md).root, { measurer: approximateMeasurer, ...options });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('animates folding while the toggled node stays still on screen', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const mm = create({ duration: 300 });
    const a = mm.result!.layout.nodes[1].node.id;
    const leaving = mm.result!.layout.nodes[3].node.id;
    const before = mm.screenRect(a)!;
    mm.toggle(a);

    vi.advanceTimersByTime(150);
    const mid = mm.element.querySelector(`[data-key="node:${leaving}"]`);
    expect(Number(mid?.getAttribute('opacity'))).toBeGreaterThan(0);
    expect(Number(mid?.getAttribute('opacity'))).toBeLessThan(1);
    expect(mm.screenRect(a)!.x).toBeCloseTo(before.x);
    expect(mm.screenRect(a)!.y).toBeCloseTo(before.y);

    vi.advanceTimersByTime(300);
    expect(mm.element.querySelector(`[data-key="node:${leaving}"]`)).toBeNull();
    expect(mm.element.querySelectorAll('[opacity]')).toHaveLength(0);
    expect(mm.screenRect(a)!.y).toBeCloseTo(before.y);
  });

  it('can reverse a fold half way through', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const mm = create({ duration: 300 });
    const a = mm.result!.layout.nodes[1].node.id;
    const before = mm.screenRect(a)!;
    mm.toggle(a);
    vi.advanceTimersByTime(100);
    mm.toggle(a);
    vi.advanceTimersByTime(400);
    expect(mm.element.querySelectorAll('[data-key^="node:"]')).toHaveLength(5);
    expect(mm.element.querySelectorAll('[opacity]')).toHaveLength(0);
    expect(mm.screenRect(a)!.y).toBeCloseTo(before.y);
  });

  it('draws at once when the user prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const mm = create({ duration: 300 });
    mm.toggle(mm.result!.layout.nodes[1].node.id);
    expect(mm.element.querySelectorAll('[data-key^="node:"]')).toHaveLength(3);
  });

  it('interpolates zoom transforms', () => {
    const a = zoomIdentity.translate(10, 20);
    const b = zoomIdentity.translate(100, 50).scale(4);
    expect(interpolateZoom(a, b, 0, 400, 300)).toEqual(a);
    const end = interpolateZoom(a, b, 1, 400, 300);
    expect([end.x, end.y, end.k]).toEqual([b.x, b.y, b.k].map((v) => expect.closeTo(v)));
    expect(interpolateZoom(a, b, 0.5, 400, 300).k).toBeCloseTo(2);
    // A pure pan moves linearly.
    const pan = interpolateZoom(a, zoomIdentity.translate(30, 20), 0.25, 400, 300);
    expect(pan.x).toBeCloseTo(15);
  });
});

describe('view API', () => {
  // Root > A > (a1, a2 > a2x), B > b1
  const md = '# Root\n\n## A\n\n- a1\n- a2\n  - a2x\n\n## B\n\n- b1';
  const create = () =>
    Markmap.create(createSvg(), parse(md).root, { measurer: approximateMeasurer, duration: 0 });

  it('folds to a level and expands everything again', () => {
    const mm = create();
    mm.foldToLevel(1);
    expect(labels(mm)).toEqual(['Root', 'A', 'B']);
    mm.foldToLevel(2);
    expect(labels(mm)).toEqual(['Root', 'A', 'a1', 'a2', 'B', 'b1']);
    mm.foldToLevel(0);
    expect(labels(mm)).toEqual(['Root']);
    mm.expandAll();
    expect(labels(mm)).toHaveLength(7);
    expect(mm.foldedIds.size).toBe(0);
  });

  it('folds and expands one subtree, one level at a time when reopened', () => {
    const mm = create();
    const a = mm.result!.layout.nodes[1].node.id;
    mm.foldAll(a);
    expect(labels(mm)).toEqual(['Root', 'A', 'B', 'b1']);
    mm.toggle(a);
    expect(labels(mm)).toEqual(['Root', 'A', 'a1', 'a2', 'B', 'b1']);
    mm.expandAll(a);
    expect(labels(mm)).toHaveLength(7);
    mm.foldAll();
    expect(labels(mm)).toEqual(['Root']);
  });

  it('keeps the node it acts on still', () => {
    const mm = create();
    const a = mm.result!.layout.nodes[1].node.id;
    const before = mm.screenRect(a)!;
    mm.foldAll(a);
    expect(mm.screenRect(a)!.y).toBeCloseTo(before.y);
    const root = mm.screenRect('root')!;
    mm.foldToLevel(1);
    expect(mm.screenRect('root')!.y).toBeCloseTo(root.y);
  });

  it('zooms in and out around the center', () => {
    const mm = create();
    const t = mm.transform;
    const center = t.invert([400, 300]);
    mm.zoomIn();
    expect(mm.transform.k).toBeCloseTo(t.k * 1.25);
    expect(mm.transform.invert([400, 300])).toEqual(center.map((v) => expect.closeTo(v)));
    mm.zoomOut();
    expect(mm.transform.k).toBeCloseTo(t.k);
  });

  it('adds up zoom steps taken during an animation', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const mm = Markmap.create(createSvg(), parse(md).root, { measurer: approximateMeasurer });
    const k = mm.transform.k;
    mm.zoomIn();
    vi.advanceTimersByTime(100);
    mm.zoomIn();
    vi.advanceTimersByTime(1000);
    expect(mm.transform.k).toBeCloseTo(k * 1.25 * 1.25);
    vi.useRealTimers();
  });
});

describe('events and color scheme', () => {
  const md = '# Root\n\n## A\n\n- a1\n\n## B';
  const create = (options = {}) =>
    Markmap.create(createSvg(), parse(md).root, {
      measurer: approximateMeasurer,
      duration: 0,
      ...options,
    });

  it('emits render, zoom and fold, and stops after unsubscribing', () => {
    const mm = create();
    const seen: string[] = [];
    const offRender = mm.on('render', (result) =>
      seen.push(`render:${result.layout.nodes.length}`),
    );
    mm.on('fold', (folded) => seen.push(`fold:${folded.size}`));
    mm.on('zoom', (t) => seen.push(`zoom:${t.k.toFixed(2)}`));
    const a = mm.result!.layout.nodes[1].node.id;
    const k = mm.transform.k;
    mm.toggle(a);
    expect(seen).toEqual(['render:3', 'fold:1']);
    seen.length = 0;
    mm.zoomIn();
    expect(seen).toEqual([`zoom:${(k * 1.25).toFixed(2)}`]);
    seen.length = 0;
    offRender();
    mm.toggle(a);
    expect(seen).toEqual(['fold:0']);
    // No change, no event.
    seen.length = 0;
    mm.expandAll();
    expect(seen).toEqual([]);
  });

  it('switches token sets with colorScheme', () => {
    const mm = create();
    const css = () => mm.element.querySelector('style')!.textContent!;
    expect(css()).not.toContain('#1e1e1e');
    mm.setOptions({ ...mm.options, colorScheme: 'dark' });
    expect(css()).toContain('--mm-bg:#1e1e1e;');
    mm.setOptions({ ...mm.options, colorScheme: 'auto' });
    expect(css()).toContain('prefers-color-scheme: dark');
    expect(resolveViewOptions({}, { colorScheme: 'dark' }).options.colorScheme).toBe('dark');
    expect(resolveViewOptions({}, { colorScheme: 'dim' }).warnings).toEqual([
      '`colorScheme` must be one of `light`, `dark`, `auto`',
    ]);
  });
});

const photoMap = () => {
  const { backend } = fakeBackend();
  backend.element.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300);
  const image = createImageContent({ loadSize: async () => ({ width: 1200, height: 900 }) });
  return Markmap.create(backend, parse('# ![Trip](trip.jpg)').root, {
    measurer: approximateMeasurer,
    duration: 0,
    plugins: [image],
  });
};

describe('images', () => {
  it('fits the loaded image as well as its placeholder', async () => {
    const mm = photoMap();
    await mm.result!.pending;
    const rect = mm.screenRect('root')!;
    expect(rect.width).toBeLessThanOrEqual(360);
    expect(rect.x + rect.width / 2).toBeCloseTo(200);
    const fitted = mm.transform;
    mm.fit();
    expect(mm.transform).toEqual(fitted);
  });

  it.each(['button', 'wheel'])('keeps a %s zoom while the image loads', async (input) => {
    const mm = photoMap();
    const before = mm.transform;
    if (input === 'button') mm.zoomIn();
    else mm.element.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
    const zoomed = mm.transform;
    expect(zoomed.k).toBeGreaterThan(before.k);
    await mm.result!.pending;
    expect(mm.transform).toEqual(zoomed);
  });

  it('respects a zoom from a listener when the final sizes arrive', async () => {
    const mm = photoMap();
    const before = mm.transform.k;
    mm.on('render', () => mm.zoomIn());
    await mm.result!.pending;
    expect(mm.transform.k).toBeGreaterThan(before);
  });

  it('keeps a move made through the zoom behavior while the image loads', async () => {
    const mm = photoMap();
    mm.zoomBehavior.translateBy(select(mm.element), 50, 0);
    const moved = mm.transform;
    await mm.result!.pending;
    expect(mm.transform).toEqual(moved);
  });

  it('fits the loaded image when the first fit is still animating', async () => {
    const mm = photoMap();
    const placeholder = mm.transform;
    mm.setOptions({ ...mm.options, duration: 50 });
    mm.fit();
    await mm.result!.pending;
    await expect.poll(() => mm.screenRect('root')!.width).toBeLessThanOrEqual(360);
    await expect.poll(() => mm.transform.k).toBeLessThan(placeholder.k);
  });

  it('leaves a map alone that a listener destroyed when the image loaded', async () => {
    const mm = photoMap();
    const setTransform = vi.spyOn(mm.backend, 'setTransform');
    mm.on('render', () => mm.destroy());
    await mm.result!.pending;
    expect(mm.tree).toBeUndefined();
    expect(setTransform).not.toHaveBeenCalled();
  });

  it('renders again once image sizes arrive', async () => {
    let resolve!: (size: { width: number; height: number }) => void;
    const plugins = [createImageContent({ loadSize: () => new Promise((r) => (resolve = r)) })];
    const mm = Markmap.create(createSvg(), parse('# ![a](a.png)').root, {
      measurer: approximateMeasurer,
      duration: 0,
      plugins,
    });
    const width = () => mm.element.querySelector('image')?.getAttribute('width');
    expect(width()).toBe('40');
    resolve({ width: 120, height: 60 });
    await expect.poll(width).toBe('120');
  });
});

/** Layout point at the center of the first primitive of `kind` (only translated groups). */
function centerOf(
  list: Primitive[],
  kind: 'hit' | 'link',
  dx = 0,
  dy = 0,
): [number, number] | undefined {
  for (const p of list) {
    if (p.kind === kind)
      return [dx + p.rect.x + p.rect.width / 2, dy + p.rect.y + p.rect.height / 2];
    if (p.kind === 'group') {
      const tx = dx + (p.transform?.[4] ?? 0);
      const found = centerOf(p.children, kind, tx, dy + (p.transform?.[5] ?? 0));
      if (found) return found;
    }
  }
  return undefined;
}

function click(mm: Markmap, [x, y]: [number, number], init: MouseEventInit = {}) {
  const [clientX, clientY] = mm.transform.apply([x, y]);
  mm.element.dispatchEvent(new MouseEvent('click', { ...init, bubbles: true, clientX, clientY }));
}

function clickFirstBranch(mm: Markmap) {
  const { rect } = mm.result!.layout.nodes[1];
  click(mm, [rect.x + rect.width / 2, rect.y + rect.height / 2]);
}

function firstBranchAnchor(mm: Markmap): [number, number] {
  const { rect, depth } = mm.result!.layout.nodes[1];
  const { x, y } = mm.theme.node.anchor(rect, 'right', {
    depth,
    path: [],
    hasChildren: true,
    folded: false,
    direction: 'right',
  });
  return [x, y];
}

const textToggles: Gestures = (mm) => {
  const onClick = (event: Event) => {
    const { clientX, clientY } = event as MouseEvent;
    const hit = mm.hitAt(...mm.layoutPoint(clientX, clientY));
    if (hit?.kind === 'node') mm.toggle(hit.nodeId);
  };
  mm.element.addEventListener('click', onClick);
  return () => mm.element.removeEventListener('click', onClick);
};

/** A backend that only records what the view asks of it. */
function fakeBackend() {
  const element = document.createElement('div');
  element.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
  document.body.append(element);
  const calls = { draws: [] as Primitive[][], css: '', transform: '', destroyed: false };
  const backend: ViewBackend = {
    element,
    draw: (primitives) => calls.draws.push(primitives),
    setTransform: ({ k, x, y }) => (calls.transform = `${x},${y},${k}`),
    setCSS: (css) => (calls.css = css),
    destroy: () => (calls.destroyed = true),
  };
  return { backend, calls };
}

/** Identifier, x and y of a finger. */
type Touched = [number, number, number];

const touchList = (points: Touched[]) =>
  points.map(([identifier, clientX, clientY]) => ({ identifier, clientX, clientY }));

const touch = (mm: Markmap, type: string, changed: Touched[], all = changed) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  mm.element.dispatchEvent(
    Object.assign(event, { touches: touchList(all), changedTouches: touchList(changed) }),
  );
};

describe('backends', () => {
  const md = '# Root\n\n## A\n\n- a1\n- a2\n  - a2x\n\n## B\n\n- b1';

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('drives any backend through the interface', () => {
    const { backend, calls } = fakeBackend();
    const mm = Markmap.create(backend, parse(md).root, {
      measurer: approximateMeasurer,
      duration: 0,
    });
    expect(mm.element).toBe(backend.element);
    expect(mm.element.classList.contains('markmap')).toBe(true);
    expect(calls.css).toContain('--mm-branch-0:');
    expect(
      calls.draws.at(-1)!.filter((p) => p.kind === 'group' && p.key?.startsWith('node:')),
    ).toHaveLength(7);
    const { k, x, y } = mm.transform;
    expect(calls.transform).toBe(`${x},${y},${k}`);
    mm.destroy();
    expect(calls.destroyed).toBe(true);
    expect(mm.element.classList.contains('markmap')).toBe(false);
  });

  it('toggles a fold by clicking its anchor', () => {
    const { backend } = fakeBackend();
    const mm = Markmap.create(backend, parse(md).root, {
      measurer: approximateMeasurer,
      duration: 0,
    });
    const a = mm.result!.layout.nodes[1];
    const anchor = mm.theme.node.anchor(a.rect, 'right', {
      depth: a.depth,
      path: [],
      hasChildren: true,
      folded: false,
      direction: 'right',
    });
    click(mm, [anchor.x, anchor.y]);
    expect(mm.foldedIds.has(a.node.id)).toBe(true);
  });

  it.each([
    ['ctrl', { ctrlKey: true }],
    ['cmd', { metaKey: true }],
  ])('toggles a whole branch on %s+click', (_, modifier) => {
    const { backend } = fakeBackend();
    const mm = Markmap.create(backend, parse(md).root, {
      measurer: approximateMeasurer,
      duration: 0,
    });
    const { node } = mm.result!.layout.nodes[1];
    const nested = node.children.find((child) => child.children.length)!;
    const clickNode = (init?: MouseEventInit) => {
      const { rect, depth } = mm.result!.layout.nodes.find((n) => n.node.id === node.id)!;
      const anchor = mm.theme.node.anchor(rect, 'right', {
        depth,
        path: [],
        hasChildren: true,
        folded: mm.foldedIds.has(node.id),
        direction: 'right',
      });
      click(mm, [anchor.x, anchor.y], init);
    };

    clickNode(modifier);
    expect(new Set(mm.foldedIds)).toEqual(new Set([node.id, nested.id]));

    clickNode(modifier);
    expect(mm.foldedIds.size).toBe(0);

    clickNode(modifier);
    clickNode();
    expect([...mm.foldedIds]).toEqual([nested.id]);
  });

  describe('gestures', () => {
    const options = { measurer: approximateMeasurer, duration: 0 };

    it('binds no input with gestures off, and still takes actions', () => {
      const { backend } = fakeBackend();
      const add = vi.spyOn(backend.element, 'addEventListener');
      const mm = Markmap.create(backend, parse(md).root, { ...options, gestures: false });
      expect(add).not.toHaveBeenCalled();
      click(mm, firstBranchAnchor(mm));
      expect(mm.foldedIds.size).toBe(0);
      mm.foldAll();
      expect(mm.foldedIds.size).toBeGreaterThan(0);
    });

    it('lets custom gestures toggle from a node body', () => {
      const mm = Markmap.create(fakeBackend().backend, parse(md).root, {
        ...options,
        gestures: textToggles,
      });
      const { id } = mm.result!.layout.nodes[1].node;
      clickFirstBranch(mm);
      expect(mm.foldedIds.has(id)).toBe(true);
    });

    it('swaps gestures when the option changes and stops them on destroy', () => {
      const stopA = vi.fn<() => void>();
      const stopB = vi.fn<() => void>();
      const a = vi.fn<Gestures>(() => stopA);
      const b = vi.fn<Gestures>(() => stopB);
      const mm = Markmap.create(fakeBackend().backend, parse(md).root, { ...options, gestures: a });
      mm.setOptions({ ...options, gestures: a });
      expect(a).toHaveBeenCalledTimes(1);
      expect(stopA).not.toHaveBeenCalled();

      mm.setOptions({ ...options, gestures: b });
      expect(stopA).toHaveBeenCalledTimes(1);
      expect(b).toHaveBeenCalledWith(mm);

      mm.destroy();
      expect(stopB).toHaveBeenCalledTimes(1);
    });

    it.each([false, true])('drags with one finger, and pinches if zoom is %s', (zoom) => {
      vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(5);
      const mm = Markmap.create(fakeBackend().backend, parse(md).root, { ...options, zoom });
      const before = mm.transform;
      touch(mm, 'touchstart', [[0, 100, 100]]);
      touch(mm, 'touchmove', [[0, 130, 100]]);
      expect(mm.transform.x).toBeCloseTo(before.x + 30);
      expect(mm.transform.k).toBe(before.k);

      const first: Touched = [0, 130, 100];
      touch(mm, 'touchstart', [[1, 230, 100]], [first, [1, 230, 100]]);
      touch(mm, 'touchmove', [[1, 180, 100]], [first, [1, 180, 100]]);
      expect(mm.transform.k < before.k).toBe(zoom);
    });

    it('moves the view from code without any gestures', () => {
      const { backend, calls } = fakeBackend();
      const mm = Markmap.create(backend, parse(md).root, { ...options, gestures: false });
      const { k } = mm.transform;
      expect(calls.transform).toBe(`${mm.transform.x},${mm.transform.y},${k}`);
      expect(k).not.toBe(1);
    });
  });

  it('opens links itself only when the backend has no link elements', () => {
    const open = vi.fn<(url: string, target: string, features: string) => void>();
    vi.stubGlobal('open', open);
    const linkMd = '# Root\n\n- [docs](https://example.com/docs)';
    const options = { measurer: approximateMeasurer, duration: 0 };

    const svg = Markmap.create(createSvg(), parse(linkMd).root, options);
    click(svg, centerOf(svg.result!.primitives, 'link')!);
    expect(open).not.toHaveBeenCalled();

    const mm = Markmap.create(fakeBackend().backend, parse(linkMd).root, options);
    click(mm, centerOf(mm.result!.primitives, 'link')!);
    expect(open).toHaveBeenCalledWith('https://example.com/docs', '_blank', 'noopener,noreferrer');
  });

  it('hit-tests where nodes are drawn mid-animation', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const tall = '# Root\n\n## A\n\n- a1\n- a2\n- a3\n- a4\n- a5\n- a6\n\n## B\n\n- b1';
    const mm = Markmap.create(createSvg(), parse(tall).root, {
      measurer: approximateMeasurer,
      duration: 400,
    });
    const nodeB = mm.result!.layout.nodes.find((n) => toPlainText(n.node.content) === 'B')!;
    const anchorOf = (rect: { x: number; y: number; width: number; height: number }) =>
      mm.theme.node.anchor(rect, 'right', {
        depth: nodeB.depth,
        path: [],
        hasChildren: true,
        folded: false,
        direction: 'right',
      });
    mm.toggle(mm.result!.layout.nodes[1].node.id);
    vi.advanceTimersByTime(200);
    // Where B is drawn now, in layout coordinates.
    const screen = mm.screenRect(nodeB.node.id)!;
    const { k } = mm.transform;
    const [x, y] = mm.transform.invert([screen.x, screen.y]);
    const mid = anchorOf({ x, y, width: screen.width / k, height: screen.height / k });
    const end = anchorOf(mm.result!.layout.byId.get(nodeB.node.id)!.rect);
    // Further than the toggle radius from where it ends up, so the final layout would miss it.
    expect(Math.hypot(mid.x - end.x, mid.y - end.y)).toBeGreaterThan(10);
    expect(mm.hitAt(mid.x, mid.y)).toEqual({ kind: 'toggle', nodeId: nodeB.node.id });
  });
});

const idOf = (mm: Markmap, label: string) => {
  let found = '';
  const visit = (node: MarkmapNode) => {
    if (toPlainText(node.content) === label) found = node.id;
    node.children.forEach(visit);
  };
  visit(mm.result!.layout.nodes[0].node);
  return found;
};

const scope = (mm: Markmap) => [...mm.element.classList].find((c) => c !== 'markmap')!;

describe('deep link APIs', () => {
  const md = '# Root\n\n## A\n\n- a1\n- a2\n  - a2x\n\n## B\n\n- b1';
  const create = (options = {}) =>
    Markmap.create(createSvg(), parse(md).root, {
      measurer: approximateMeasurer,
      duration: 0,
      ...options,
    });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('replaces the fold state in one redraw and one event', () => {
    const mm = create();
    const [a, b] = [idOf(mm, 'A'), idOf(mm, 'B')];
    mm.setFolded(a, true);
    const renders = vi.fn<() => void>();
    const folds = vi.fn<() => void>();
    mm.on('render', renders);
    mm.on('fold', folds);
    mm.setFoldedIds([b, 'gone']);
    expect([...mm.foldedIds]).toEqual([b]);
    expect(renders).toHaveBeenCalledOnce();
    expect(folds).toHaveBeenCalledOnce();
    mm.setFoldedIds([b]);
    expect(renders).toHaveBeenCalledOnce();
  });

  it('ignores nodes with no children', () => {
    const mm = create();
    mm.setFoldedIds([idOf(mm, 'b1')]);
    expect(mm.foldedIds.size).toBe(0);
  });

  it('can restore a fold state without animating', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const mm = create({ duration: 300 });
    const leaf = idOf(mm, 'a2x');
    mm.setFoldedIds([idOf(mm, 'A')], { animate: false });
    expect(mm.element.querySelector(`[data-key="node:${leaf}"]`)).toBeNull();
  });

  it('unfolds ancestors and centers on a node', () => {
    const mm = create();
    const leaf = idOf(mm, 'a2x');
    mm.setFolded(idOf(mm, 'a2'), true);
    mm.setFolded(idOf(mm, 'A'), true);
    expect(mm.focusNode(leaf, { animate: false })).toBe(true);
    expect(mm.foldedIds.size).toBe(0);
    const rect = mm.screenRect(leaf)!;
    expect(rect.x + rect.width / 2).toBeCloseTo(400);
    expect(rect.y + rect.height / 2).toBeCloseTo(300);
  });

  it('keeps the zoom unless given a scale, within the zoom limits', () => {
    const mm = create();
    const { k } = mm.transform;
    mm.focusNode(idOf(mm, 'B'), { animate: false });
    expect(mm.transform.k).toBe(k);
    mm.focusNode(idOf(mm, 'B'), { animate: false, scale: 1.5 });
    expect(mm.transform.k).toBe(1.5);
  });

  it('keeps a focused node folded, and reports unknown ids', () => {
    const mm = create();
    const a = idOf(mm, 'A');
    mm.setFolded(a, true);
    mm.focusNode(a, { animate: false });
    expect(mm.foldedIds.has(a)).toBe(true);
    expect(mm.focusNode('gone')).toBe(false);
  });
});

describe('themes per map', () => {
  it('scopes theme CSS to each map and cleans up', () => {
    const options = { measurer: approximateMeasurer, duration: 0 };
    const a = Markmap.create(createSvg(), parse('# A').root, options);
    const b = Markmap.create(createSvg(), parse('# B').root, options);
    expect(scope(a)).not.toBe(scope(b));
    const css = a.element.querySelector('style')!.textContent!;
    expect(css.startsWith(`.${scope(a)}{`)).toBe(true);
    expect(css).not.toContain(scope(b));
    a.destroy();
    expect(a.element.classList).toHaveLength(0);
  });
});

const smallMap = (options = {}) =>
  Markmap.create(createSvg(), parse('# Root\n\n## A\n\n## B').root, {
    measurer: approximateMeasurer,
    duration: 0,
    ...options,
  });

describe('zoom limits', () => {
  it.each([
    [40, 200],
    [200, 24],
  ])('keeps fit invertible when padding fills a %d by %d view', (width, height) => {
    const mm = Markmap.create(createSvg(width, height), parse('# Root\n\n## A').root, {
      measurer: approximateMeasurer,
      duration: 0,
    });
    const scale = mm.transform.k;
    expect(scale).toBeGreaterThan(0);
    expect(mm.scaleLimits[0]).toBeGreaterThan(0);
    mm.zoomIn();
    expect(mm.transform.k).toBeGreaterThan(scale);
    expect(mm.layoutPoint(width / 2, height / 2).every(Number.isFinite)).toBe(true);
  });

  it('stops zooming at the limits', () => {
    const mm = smallMap({ minScale: 0.5, maxScale: 3 });
    expect(mm.scaleLimits).toEqual([0.5, 3]);
    for (let i = 0; i < 20; i += 1) mm.zoomIn();
    expect(mm.transform.k).toBe(3);
    for (let i = 0; i < 20; i += 1) mm.zoomOut();
    expect(mm.transform.k).toBe(0.5);
  });

  it('lets fit go past the limits without zooming jumping back', () => {
    const mm = smallMap({ minScale: 2, maxScale: 3, fitMaxScale: 1 });
    expect(mm.transform.k).toBe(1);
    expect(mm.scaleLimits).toEqual([1, 3]);
    mm.zoomOut();
    expect(mm.transform.k).toBe(1);
  });

  it('reads limits from frontmatter options', () => {
    const { options } = resolveViewOptions({}, { minScale: 0.2, maxScale: 4 });
    expect(options).toMatchObject({ minScale: 0.2, maxScale: 4 });
  });

  it('offers the tree and its theme class', () => {
    const mm = smallMap();
    expect(mm.tree?.children).toHaveLength(2);
    expect(mm.element.classList.contains(mm.themeClass)).toBe(true);
  });
});
