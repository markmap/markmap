// @vitest-environment happy-dom
import type { Primitive } from '@markmap/core';
import { parse } from '@markmap/parse';
import { approximateMeasurer } from '@markmap/render';
import { afterEach, describe, expect, it } from 'vitest';
import { Markmap } from '.';
import { notesToHtml } from './notes-html';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.getBoundingClientRect = () => ({ x: 0, y: 0, width: 800, height: 600 }) as DOMRect;
  document.body.append(svg);
  return svg;
}

const dot = (mm: Markmap) => mm.element.querySelector<SVGElement>('[data-action="notes"]')!;

/** Layout point at the center of the first `hit` primitive (only translated groups). */
function hitCenter(list: Primitive[], dx = 0, dy = 0): [number, number] | undefined {
  for (const p of list) {
    if (p.kind === 'hit')
      return [dx + p.rect.x + p.rect.width / 2, dy + p.rect.y + p.rect.height / 2];
    if (p.kind === 'group') {
      const found = hitCenter(
        p.children,
        dx + (p.transform?.[4] ?? 0),
        dy + (p.transform?.[5] ?? 0),
      );
      if (found) return found;
    }
  }
  return undefined;
}

/** Click where the note dot is drawn, as a user would. */
function clickDot(mm: Markmap) {
  const [clientX, clientY] = mm.transform.apply(hitCenter(mm.result!.primitives)!);
  mm.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }));
}
const notesOf = (md: string) => parse(md).root.children[0].notes;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('notesToHtml', () => {
  it('renders blocks, including GFM and highlights', async () => {
    const html = await notesToHtml(
      notesOf(
        '- a\n\n  Some **text** and ==mark==.\n\n  ```js\n  const x = 1;\n  ```\n\n  | h |\n  | - |\n  | c |',
      ),
    );
    expect(html).toContain('<p>Some <strong>text</strong> and <mark>mark</mark>.</p>');
    expect(html).toContain(
      '<pre><code class="language-js hljs"><span class="hljs-keyword">const</span> x = <span class="hljs-number">1</span>;\n</code></pre>',
    );
    expect(html).toContain('<td>c</td>');
  });

  it('shows footnotes that are defined in another section', async () => {
    const [a, b] = parse('# R\n\n## A\n\nText[^1].\n\n## B[^1]\n\n## C\n\n[^1]: Footnote.').root
      .children;
    expect(await notesToHtml(a.notes)).toContain('<p>Footnote. <a');
    expect(await notesToHtml(b.notes)).toBe('<p>Footnote.</p>');
  });

  it.each(['1', 'é'])('links footnote %s and its references to each other', async (name) => {
    document.body.innerHTML = await notesToHtml(
      notesOf(`# R\n\n## A\n\nOne[^${name}] and two[^${name}].\n\n[^${name}]: Note.`),
    );
    const [one, two, backToOne, backToTwo] = document.querySelectorAll('a');
    const { id } = document.querySelector('li')!;
    expect(one.getAttribute('href')).toBe(`#${id}`);
    expect(two.getAttribute('href')).toBe(`#${id}`);
    expect(backToOne.getAttribute('href')).toBe(`#${one.id}`);
    expect(backToTwo.getAttribute('href')).toBe(`#${two.id}`);
    expect(document.querySelector('[target]')).toBeNull();
  });

  it('opens links in a new tab and drops unsafe URLs', async () => {
    const html = await notesToHtml(
      notesOf('- a\n\n  [ok](https://x.y) [bad](javascript:alert(1))'),
    );
    expect(html).toContain(
      '<a href="https://x.y" target="_blank" rel="noopener noreferrer">ok</a>',
    );
    expect(html).not.toContain('javascript:');
  });

  it('never contains raw HTML; sized <img> tags come through clean', async () => {
    const html = await notesToHtml(
      notesOf(
        '- a\n\n  x <img src=x.png width=40 onerror=alert(1)> <b>y</b> <img src="javascript:alert(1)">',
      ),
    );
    expect(html).toContain('<img src="x.png" alt="" width="40">');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('javascript:');
  });
});

describe('code highlighting', () => {
  it('leaves unknown languages, plain blocks and opted-out popovers alone', async () => {
    const notes = notesOf('- a\n\n  ```nosuchlang\n  if\n  ```\n\n  ```\n  if\n  ```');
    const html = await notesToHtml(notes);
    expect(html).not.toContain('hljs');
    const off = await notesToHtml(notesOf('- a\n\n  ```js\n  if\n  ```'), {
      highlight: false,
    });
    expect(off).toBe('<pre><code class="language-js">if\n</code></pre>');
  });

  it('only adds spans: markup in code stays text', async () => {
    const html = await notesToHtml(
      notesOf('- a\n\n  ```html\n  <img src=x onerror=alert(1)>\n  ```'),
    );
    expect(html).toContain('&#x3C;');
    expect(html).not.toContain('<img');
  });

  it('runs plugin popover hooks after sanitizing', async () => {
    const html = await notesToHtml(notesOf('- a\n\n  text'), {
      plugins: [
        {
          name: 'raw',
          popover(tree) {
            tree.children.push({ type: 'raw', value: '<svg data-ok="1"></svg>' });
          },
        },
      ],
    });
    expect(html).toBe('<p>text</p><svg data-ok="1"></svg>');
  });
});

/** Click a link and return whether the browser would follow it. */
function follow(link: Element) {
  let followed = false;
  const stop = (event: Event) => {
    followed = !event.defaultPrevented;
    event.preventDefault();
  };
  document.addEventListener('click', stop, { once: true });
  link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  return followed;
}

describe('note popover', () => {
  const md = '# R\n\n- with notes\n\n  A note with [a link](https://x.y).\n\n- plain';
  const create = () =>
    Markmap.create(createSvg(), parse(md).root, { measurer: approximateMeasurer });

  it('draws one hit area per node with notes', () => {
    const mm = create();
    expect(mm.element.querySelectorAll('[data-action="notes"]')).toHaveLength(1);
    expect(dot(mm).closest('[data-node-id]')?.getAttribute('data-node-id')).toBe(
      mm.result!.layout.nodes[1].node.id,
    );
  });

  it('opens on click and closes on a second click', async () => {
    const mm = create();
    clickDot(mm);
    await expect.poll(() => document.querySelector('.markmap-popover')).not.toBeNull();
    const popover = document.querySelector<HTMLElement>('.markmap-popover')!;
    expect(popover.innerHTML).toContain('<a href="https://x.y"');
    expect(popover.getAttribute('role')).toBe('dialog');
    expect(popover.style.getPropertyValue('--mm-link')).toBe('#0097e6');
    expect(mm.openNoteId).toBe(mm.result!.layout.nodes[1].node.id);
    clickDot(mm);
    expect(document.querySelector('.markmap-popover')).toBeNull();
  });

  it('closes on Escape, outside clicks and when the node goes away', async () => {
    const mm = create();
    const id = mm.result!.layout.nodes[1].node.id;
    await mm.openNotes(id);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(mm.openNoteId).toBeUndefined();

    await mm.openNotes(id);
    document
      .querySelector('.markmap-popover')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(mm.openNoteId).toBe(id);
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(mm.openNoteId).toBeUndefined();

    await mm.openNotes(id);
    mm.setTree(parse('# R\n\n- plain').root);
    expect(document.querySelector('.markmap-popover')).toBeNull();
  });

  it('ignores a popover that finished loading after it was closed', async () => {
    const mm = create();
    const opening = mm.openNotes(mm.result!.layout.nodes[1].node.id);
    mm.closeNotes();
    await opening;
    expect(document.querySelector('.markmap-popover')).toBeNull();
  });

  it.each([
    ['removed', (mm: Markmap) => mm.setTree(parse('# R\n\n- plain').root)],
    ['hidden', (mm: Markmap) => mm.foldAll()],
  ])('ignores a popover whose node was %s while it loaded', async (_, change) => {
    const mm = create();
    const opening = mm.openNotes(mm.result!.layout.nodes[1].node.id);
    change(mm);
    await opening;
    expect(document.querySelector('.markmap-popover')).toBeNull();
  });

  it('shows the latest notes when they change while the popover loads', async () => {
    const mm = create();
    const { id } = mm.result!.layout.nodes[1].node;
    const opening = mm.openNotes(id);
    mm.setTree(parse(md.replace('A note', 'An edited note')).root);
    expect(mm.result!.layout.nodes[1].node.id).toBe(id);
    await opening;
    expect(document.querySelector('.markmap-popover')!.textContent).toContain('An edited note');
    mm.closeNotes();
  });

  it('stays up to date while it is open', async () => {
    const mm = create();
    const { id } = mm.result!.layout.nodes[1].node;
    await mm.openNotes(id);
    const popover = document.querySelector<HTMLElement>('.markmap-popover')!;
    const edited = md.replace('A note', 'An edited note');
    mm.setTree(parse(edited).root);
    await expect.poll(() => popover.textContent).toContain('An edited note');

    // Notes that stay the same are left alone, so text in them can stay selected.
    const link = popover.querySelector('a');
    mm.setTree(parse(`${edited} item`).root, { direction: 'rtl' });
    await expect.poll(() => popover.dir).toBe('rtl');
    expect(popover.querySelector('a')).toBe(link);
    expect(mm.openNoteId).toBe(id);
    mm.closeNotes();
  });

  it('does not reopen a popover that was closed while it updated', async () => {
    const mm = create();
    await mm.openNotes(mm.result!.layout.nodes[1].node.id);
    mm.setTree(parse(md.replace('A note', 'An edited note')).root);
    mm.closeNotes();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('.markmap-popover')).toBeNull();
  });

  it('follows the direction of the map', async () => {
    const mm = create();
    const id = mm.result!.layout.nodes[1].node.id;
    await mm.openNotes(id);
    expect(document.querySelector<HTMLElement>('.markmap-popover')!.dir).toBe('ltr');
    mm.setOptions({ direction: 'rtl' });
    await mm.openNotes(id);
    expect(document.querySelector<HTMLElement>('.markmap-popover')!.dir).toBe('rtl');
    mm.closeNotes();
  });

  it('jumps between a footnote and its reference inside the popover', async () => {
    const root = parse('# R\n\n- a\n\n  Text[^1] and [a link](#top).\n\n[^1]: Note.').root;
    const mm = Markmap.create(createSvg(), root, { measurer: approximateMeasurer });
    await mm.openNotes(mm.result!.layout.nodes[1].node.id);
    const popover = document.querySelector('.markmap-popover')!;
    const scrolled: unknown[][] = [];
    for (const el of popover.querySelectorAll('*'))
      el.scrollIntoView = (to) => scrolled.push([el, to]);

    const [ref, plain, back] = popover.querySelectorAll('a');
    expect(follow(ref)).toBe(false);
    expect(scrolled).toEqual([[popover.querySelector('li'), { block: 'start' }]]);
    expect(follow(back)).toBe(false);
    expect(scrolled.at(-1)![0]).toBe(ref);
    expect(follow(plain)).toBe(true);
    expect(scrolled).toHaveLength(2);
    expect(mm.openNoteId).toBeDefined();
    mm.closeNotes();
  });

  it('does nothing for nodes without notes', async () => {
    const mm = create();
    await mm.openNotes(mm.result!.layout.nodes[2].node.id);
    expect(mm.openNoteId).toBeUndefined();
  });
});
