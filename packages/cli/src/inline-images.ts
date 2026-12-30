import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { findLocalFile, localPath } from '@markmap/node-utils';

/** The types `sanitizeImageUrl` lets through as data URLs. */
const IMAGE_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

async function toDataUrl(url: string, baseDir: string): Promise<string> {
  const type = IMAGE_TYPES[extname(localPath(url, baseDir) ?? '').toLowerCase()];
  if (!type) throw new Error('not a supported image type');
  const file = await findLocalFile(url, baseDir);
  if (!file) throw new Error("outside the Markdown file's folder");
  return `data:${type};base64,${(await readFile(file)).toString('base64')}`;
}

/**
 * Data URLs for local images, by the URL in the Markdown. Only files in `baseDir` are
 * read: Markdown from someone else must not be able to pull other files into a page
 * that gets shared. Anything skipped is reported and keeps its URL.
 */
export async function inlineImages(
  urls: Iterable<string>,
  baseDir: string,
  warn: (message: string) => void,
): Promise<Map<string, string>> {
  const images = new Map<string, string>();
  const local = [...new Set(urls)].filter((url) => localPath(url, baseDir));
  await Promise.all(
    local.map(async (url) => {
      try {
        images.set(url, await toDataUrl(url, baseDir));
      } catch (error) {
        const reason = (error as NodeJS.ErrnoException).code ?? (error as Error).message;
        warn(`Image ${url} not included: ${reason}`);
      }
    }),
  );
  return images;
}
