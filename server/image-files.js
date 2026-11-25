import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export function imageFiles(directory, kind, prefix) {
  mkdirSync(directory, { recursive: true });

  function valid(filename) {
    return typeof filename === 'string' && filename.startsWith(kind + '-') && /^[0-9a-f-]{36}\.webp$/.test(filename.slice(kind.length + 1));
  }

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

  async function storedUrls() {
    let entries;
    try { entries = await readdir(directory, { withFileTypes: true }); }
    catch (error) {
      if (error.code === 'ENOENT') return new Set();
      throw error;
    }
    return new Set(entries.filter(entry => entry.isFile() && valid(entry.name)).map(entry => prefix + entry.name));
  }

  async function exists(filename) {
    if (!valid(filename)) return false;
    try { return (await lstat(join(directory, filename))).isFile(); }
    catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  return { prefix, valid, write, remove, storedUrls, exists };
}
