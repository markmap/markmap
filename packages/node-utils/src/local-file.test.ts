import { mkdir, mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { findLocalFile, localPath } from './local-file';

describe('localPath', () => {
  const dir = join(tmpdir(), 'docs');

  it.each([
    ['img/a%20b.png', 'a b.png'],
    ['img/a.png?v=2', 'a.png'],
    ['img/a.png#width=100', 'a.png'],
    ['img/a.png?v=2#width=100', 'a.png'],
    ['img/C%23.png', 'C#.png'],
    ['img/what%3F.png?v=2', 'what?.png'],
  ])('reads %s as %s', (url, name) => {
    expect(localPath(url, dir)).toBe(join(dir, 'img', name));
  });

  it.each(['', '?v=2', '#top', 'https://example.com/a.png', 'data:,x', '%.png'])(
    'finds no path in "%s"',
    (url) => {
      expect(localPath(url, dir)).toBeUndefined();
    },
  );

  it('does not treat network paths as local files', () => {
    const urls = ['//example.invalid/a.png', '%2F%2Fexample.invalid/a.png'];
    if (sep === '\\') {
      urls.push(
        String.raw`\\example.invalid\share\a.png`,
        String.raw`/\example.invalid/a.png`,
        '%5C%5Cexample.invalid/a.png',
      );
    }
    for (const url of urls) expect(localPath(url, dir)).toBeUndefined();
  });
});

describe('findLocalFile', () => {
  let base: string;

  beforeAll(async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'markmap-')));
    base = join(root, 'docs');
    await mkdir(base);
    await writeFile(join(base, 'a.png'), 'image');
    await writeFile(join(root, 'secret.png'), 'secret');
    await symlink(join(base, 'a.png'), join(base, 'inside.png'));
    await symlink(join(root, 'secret.png'), join(base, 'outside.png'));
  });

  it('gives the real path of a file in the folder', async () => {
    expect(await findLocalFile('a.png?v=2', base)).toBe(join(base, 'a.png'));
    expect(await findLocalFile('inside.png', base)).toBe(join(base, 'a.png'));
  });

  it.each(['../secret.png', '..%2Fsecret.png?v=2', 'outside.png', '//example.invalid/a.png'])(
    'does not give %s',
    async (url) => {
      expect(await findLocalFile(url, base)).toBeUndefined();
    },
  );

  it('does not give an absolute path outside the folder', async () => {
    expect(await findLocalFile(join(base, '..', 'secret.png'), base)).toBeUndefined();
  });

  it('rejects for a missing file', async () => {
    await expect(findLocalFile('nope.png', base)).rejects.toThrow(/ENOENT/);
  });
});
