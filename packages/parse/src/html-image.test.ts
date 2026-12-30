import { toPlainText } from '@markmap/core';
import type { Image, Paragraph } from 'mdast';
import { describe, expect, it } from 'vitest';
import { parseHtmlImage } from './html-image';
import { parse } from './parse';

describe('parseHtmlImage', () => {
  it('reads src, alt and pixel sizes', () => {
    expect(parseHtmlImage('<img src="a.png" width="120" height="80px" alt="A &amp; B">')).toEqual({
      src: 'a.png',
      alt: 'A & B',
      width: 120,
      height: 80,
    });
    expect(parseHtmlImage("<img src='x.png' width=50%/>")).toEqual({
      src: 'x.png',
      alt: '',
      width: undefined,
      height: undefined,
    });
  });

  it('reads uppercase PX sizes and attributes with underscores or colons', () => {
    // CSS units are case-insensitive, and other tools write attributes such
    // as `data_id` or `xml:lang` on the tags they emit.
    expect(
      parseHtmlImage('<img src="a.png" width="120PX" height="80Px" data_id="1" xml:lang="en">'),
    ).toEqual({ src: 'a.png', alt: '', width: 120, height: 80 });
  });

  it('decodes character references like a Markdown image does', () => {
    // WordPress and Jetpack write `&#038;` between the parameters of an image URL.
    const html =
      '<img src="https://i0.wp.com/a.jpg?resize=300%2C200&#038;ssl=1" alt="Don&#8217;t &#x26; &copy; &nbsp;">';
    expect(parseHtmlImage(html)).toMatchObject({
      src: 'https://i0.wp.com/a.jpg?resize=300%2C200&ssl=1',
      alt: 'Don\u2019t & \u00a9 \u00a0',
    });
    expect(parseHtmlImage('<img src="a.png?x=1&amp;y=2&unknown;z=&#xZZ;">')?.src).toBe(
      'a.png?x=1&y=2&unknown;z=&#xZZ;',
    );
    const { root } = parse('- <img src="b.png?w=1&#38;h=2">\n- ![](b.png?w=1&#38;h=2)');
    expect(root.children.map((child) => (child.content[0] as Image).url)).toEqual([
      'b.png?w=1&h=2',
      'b.png?w=1&h=2',
    ]);
  });

  it('ignores other attributes but drops anything malformed or extra', () => {
    expect(parseHtmlImage('<img src="a.png" onerror="alert(1)" align="right">')?.src).toBe('a.png');
    for (const html of [
      '<img>',
      '<img src="">',
      '<img src="a.png"><b>',
      'x <img src="a.png">',
      '<img src="a.png" <script>>',
      '<image src="a.png">',
      '<img src="a.png" alt="x>',
    ]) {
      expect(parseHtmlImage(html)).toBeUndefined();
    }
  });
});

describe('parse with <img>', () => {
  it('turns inline and standalone tags into image nodes', () => {
    const { root } = parse(
      '# Logo <img src="logo.png" width="32" height="32" alt="logo">\n\n- <img src="b.png">\n- a <b>bold</b>',
    );
    const [image] = root.content.filter((n) => n.type === 'image') as Image[];
    expect(image).toMatchObject({ url: 'logo.png', alt: 'logo', data: { width: 32, height: 32 } });
    expect(root.children[0].content).toMatchObject([{ type: 'image', url: 'b.png' }]);
    // Other HTML is still dropped.
    expect(toPlainText(root.children[1].content)).toBe('a bold');
  });

  it('keeps sized images in notes', () => {
    const { root } = parse('- a\n\n  <img src="c.png" width="200">');
    const block = root.children[0].notes[0].block as Paragraph;
    expect(block.children[0]).toMatchObject({ type: 'image', url: 'c.png', data: { width: 200 } });
  });
});
