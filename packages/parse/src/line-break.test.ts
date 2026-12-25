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

  it('works in notes', () => {
    const { root } = parse('# T\n\n| a |\n| - |\n| x<br>y |');
    const table = root.notes[0].block as Table;
    expect(toPlainText(table.children[1].children[0].children)).toBe('x\ny');
  });
});
