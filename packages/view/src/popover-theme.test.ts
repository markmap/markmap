// @vitest-environment happy-dom
import type { MarkmapNode, Theme } from '@markmap/core';
import { approximateMeasurer, classicTheme } from '@markmap/render';
import { expect, it } from 'vitest';
import { Markmap } from '.';
import { Popover } from './popover';

it('removes previous theme tokens from an open note when the new theme omits them', async () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.getBoundingClientRect = () => ({ x: 0, y: 0, width: 800, height: 600 }) as DOMRect;
  document.body.append(svg);
  const root: MarkmapNode = {
    id: 'root',
    type: 'heading',
    content: [{ type: 'text', value: 'Root' }],
    notes: [
      {
        after: 0,
        block: { type: 'paragraph', children: [{ type: 'text', value: 'A note' }] },
      },
    ],
    data: {},
    children: [],
  };
  const oldTheme: Theme = {
    ...classicTheme,
    tokens: { ...classicTheme.tokens, 'mm-bg': '#000', 'mm-text': '#fff' },
  };
  const tokens = { ...classicTheme.tokens };
  const darkTokens = { ...classicTheme.darkTokens };
  delete tokens['mm-bg'];
  delete darkTokens['mm-bg'];
  const newTheme: Theme = { ...classicTheme, tokens, darkTokens };
  const options = {
    measurer: approximateMeasurer,
    duration: 0,
    gestures: false as const,
    colorScheme: 'light' as const,
  };
  const mm = Markmap.create(svg, root, { ...options, theme: oldTheme });
  try {
    await mm.openNotes(root.id);
    const popover = document.querySelector<HTMLElement>('.markmap-popover')!;
    const content = popover.firstElementChild;
    expect(content).not.toBeNull();
    expect(popover.textContent).toBe('A note');
    expect(popover.style.getPropertyValue('--mm-bg')).toBe('#000');
    expect(popover.style.getPropertyValue('--mm-text')).toBe('#fff');

    mm.setOptions({ ...options, theme: newTheme });
    await expect.poll(() => popover.style.getPropertyValue('--mm-text')).toBe('#333');
    expect(mm.openNoteId).toBe(root.id);
    expect(document.querySelector('.markmap-popover')).toBe(popover);
    expect(popover.firstElementChild).toBe(content);
    const updatedBackground = popover.style.getPropertyValue('--mm-bg');

    mm.closeNotes();
    await mm.openNotes(root.id);
    const reopened = document.querySelector<HTMLElement>('.markmap-popover')!;
    expect(reopened.style.getPropertyValue('--mm-text')).toBe('#333');
    expect(reopened.style.getPropertyValue('--mm-bg')).toBe('');
    expect(updatedBackground).toBe(reopened.style.getPropertyValue('--mm-bg'));
  } finally {
    mm.destroy();
    svg.remove();
  }
});

it('removes only obsolete theme tokens and can reintroduce them', () => {
  const popover = new Popover(document, 'A note', { 'mm-bg': '#000', 'mm-text': '#fff' });
  try {
    const content = popover.el.firstChild;
    expect(content).not.toBeNull();
    popover.el.style.setProperty('--custom-note', '8px');
    popover.el.style.left = '20px';

    popover.update('A note', { 'mm-text': '#333' }, 'rtl');
    expect(popover.el.style.getPropertyValue('--mm-bg')).toBe('');
    expect(popover.el.style.getPropertyValue('--mm-text')).toBe('#333');
    expect(popover.el.style.getPropertyValue('--custom-note')).toBe('8px');
    expect(popover.el.style.left).toBe('20px');
    expect(popover.el.dir).toBe('rtl');
    expect(popover.el.firstChild).toBe(content);

    popover.update('A note', { 'mm-bg': '#fff', 'mm-text': '#333' }, 'ltr');
    expect(popover.el.style.getPropertyValue('--mm-bg')).toBe('#fff');
    expect(popover.el.style.getPropertyValue('--custom-note')).toBe('8px');
    expect(popover.el.style.left).toBe('20px');
    expect(popover.el.dir).toBe('ltr');
    expect(popover.el.firstChild).toBe(content);
  } finally {
    popover.destroy();
  }
});
