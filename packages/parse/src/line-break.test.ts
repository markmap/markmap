import { toPlainText } from '@markmap/core';
import type { Table } from 'mdast';
import { describe, expect, it } from 'vitest';
import { parse } from './parse';

const label = (md: string) => parse(`- ${md}`).root.children[0].content;

describe('remarkLineBreaks', () => {
  it('turns <br> into a line break in labels', () => {
    const lines = [{ type: 'text', value: 'a' }, { type: 'break' }, { type: 'text', value: 'b' }];
    for (const br of ['<br>', '<br/>', '<BR />', ' <br> ', '<br>\n  ', '  \n  ']) {
      expect(label(`a${br}b`)).toEqual(lines);
    }
    expect(toPlainText(parse('# a<br>b').root.content)).toBe('a\nb');
    expect(toPlainText(label('**a**<br>`b`'))).toBe('a\nb');
    expect(toPlainText(label('**a<br>b** c'))).toBe('a\nb c');
  });

  it('keeps every line break', () => {
    expect(toPlainText(label('a<br><br>b'))).toBe('a\n\nb');
    expect(toPlainText(label('a<br> <br>b'))).toBe('a\n\nb');
    expect(toPlainText(label('**a<br>** b'))).toBe('a\n b');
  });

  it('drops it at the edges of a block and leaves code alone', () => {
    expect(label('<br>a<br>')).toEqual([{ type: 'text', value: 'a' }]);
    expect(label('`<br>`')).toEqual([{ type: 'inlineCode', value: '<br>' }]);
    expect(label('\\<br>')).toEqual([{ type: 'text', value: '<br>' }]);
  });

  it.each(['**<br>a**', '**a<br>**', '**<br>*a*<br>**'])(
    'drops line breaks at block edges inside formatting: %s',
    (md) => {
      expect(toPlainText(label(md))).toBe('a');
    },
  );

  it('trims nested breaks in headings and table cells without losing formatting', () => {
    const { root } = parse('# **<br>a<br>**\n\n| b |\n| - |\n| **c<br>** |');
    expect(root.content).toEqual([{ type: 'strong', children: [{ type: 'text', value: 'a' }] }]);
    const table = root.notes[0].block as Table;
    expect(toPlainText(table.children[1].children[0].children)).toBe('c');
  });

  it('leaves no empty text before a line break', () => {
    expect(label('**a** <br> b')).toEqual([
      { type: 'strong', children: [{ type: 'text', value: 'a' }] },
      { type: 'break' },
      { type: 'text', value: 'b' },
    ]);
  });

  it('drops it between blocks', () => {
    const { root } = parse('# A\n\n<br>\n\n## B\n\n- <br>\n- c\n\n  <br>');
    const [b] = root.children;
    expect(root.notes).toEqual([]);
    expect(b.children.map((node) => [node.content, node.notes])).toEqual([
      [[], []],
      [[{ type: 'text', value: 'c' }], []],
    ]);
  });

  it('looks past magic comments at the edges of a label', () => {
    const fold = '<!-- markmap: fold -->';
    const lines = [{ type: 'text', value: 'a' }];
    for (const md of [
      `# a<br>${fold}`,
      `# a <br> ${fold} <br>`,
      `# ${fold} <br>a`,
      `# <br> ${fold} <br> a`,
    ]) {
      const { root } = parse(md);
      expect(root.content).toEqual(lines);
      expect(root.data.fold).toBe(true);
    }
    expect(toPlainText(label(`a ${fold} <br> ${fold} b`))).toBe('a\nb');
  });

  it('works in notes', () => {
    const { root } = parse('# T\n\n| a |\n| - |\n| x<br>y |');
    const table = root.notes[0].block as Table;
    expect(toPlainText(table.children[1].children[0].children)).toBe('x\ny');
  });
});
