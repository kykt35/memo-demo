import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const memoImagePrefix = '/api/memos/images/';

export function validImageFilename(filename, kind) {
  return typeof filename === 'string' && filename.startsWith(kind + '-') && /^[0-9a-f-]{36}\.webp$/.test(filename.slice(kind.length + 1));
}

export function imageFiles(directory, kind, prefix) {
  mkdirSync(directory, { recursive: true });

  const valid = filename => validImageFilename(filename, kind);

  function remove(url) {
    if (!url?.startsWith(prefix)) return;
    const filename = url.slice(prefix.length);
    if (!valid(filename)) return;
    try { rmSync(join(directory, filename), { force: true }); }
    catch (error) { console.error('画像ファイルの削除に失敗しました', error.code); }
  }

  function write(bytes) {
    const filename = kind + '-' + randomUUID() + '.webp';
    const url = prefix + filename;
    try {
      writeFileSync(join(directory, filename), bytes, { flag: 'wx', flush: true });
    } catch (error) {
      if (error.code !== 'EEXIST') remove(url);
      throw error;
    }
    return url;
  }

  return { valid, write, remove };
}
