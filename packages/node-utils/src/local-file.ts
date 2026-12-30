import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

/** Has a scheme, or is `//host/…`: not a file next to the Markdown. */
const NOT_A_PATH = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
/** `\\host\…` or `/\host/…` once decoded: a network share on Windows. */
const NETWORK_PATH = sep === '\\' ? /^[\\/]{2}/ : /^\/\//;

/**
 * The file a URL in the Markdown points at, if it can point at one. A query or fragment
 * (`img.png?v=2`) is not part of the file name, but an encoded one is: `C%23.png` is the
 * file `C#.png`. The file may be outside `baseDir`: read what {@link findLocalFile} gives.
 */
export function localPath(url: string, baseDir: string): string | undefined {
  const [encoded] = url.split(/[?#]/, 1);
  if (!encoded || NOT_A_PATH.test(url)) return undefined;
  try {
    const path = decodeURIComponent(encoded);
    return NETWORK_PATH.test(path) ? undefined : resolve(baseDir, path);
  } catch {
    return undefined;
  }
}

/**
 * The real path of the file a URL points at, or `undefined` if it is not a file inside
 * `baseDir`: Markdown from someone else must not be able to pull other files into an
 * export that gets shared. Rejects if the file does not exist.
 */
export async function findLocalFile(url: string, baseDir: string): Promise<string | undefined> {
  const base = await realpath(baseDir);
  // Before `realpath`, which would already contact the host of a network path.
  const target = localPath(url, base);
  if (!target) return undefined;
  // After `realpath`, so links cannot point out of the folder either.
  const file = await realpath(target);
  const path = relative(base, file);
  const outside = path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path);
  return outside ? undefined : file;
}
