import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import { extname, join, win32 } from 'node:path';
import sharp from 'sharp';
import { imageFiles, memoImagePrefix } from './image-files.js';

function jpegName(original, id) {
  const name = win32.basename(original ?? '').toWellFormed();
  const stem = win32.basename(name, extname(name)).replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_').trim();
  return (stem || 'memo-' + id) + '.jpg';
}

export function adminAttachments(db, directory) {
  const router = Router();
  const files = imageFiles(directory, 'memo', memoImagePrefix);
  const list = db.prepare(`
    SELECT memos.id, users.username, memos.image, memos.image_filename
    FROM memos JOIN users ON users.id = memos.user_id
    WHERE memos.image IS NOT NULL ORDER BY memos.updated_at DESC, memos.id DESC
  `);
  const find = db.prepare('SELECT id, image_filename FROM memos WHERE image = ?');
  router.get('/', (_req, res) => {
    res.json(list.all().map(row => ({
      key: row.image.slice(memoImagePrefix.length), username: row.username,
      originalName: row.image_filename, downloadName: jpegName(row.image_filename, row.id)
    })));
  });
  router.get('/:key', async (req, res) => {
    const { key } = req.params;
    const memo = files.valid(key) && find.get(memoImagePrefix + key);
    const missing = () => res.status(404).json({ error: '添付画像が見つかりません。一覧を再読み込みしてください。' });
    if (!memo) return missing();
    let bytes;
    try { bytes = await readFile(join(directory, key)); }
    catch (error) {
      if (error.code === 'ENOENT') return missing();
      throw error;
    }
    const jpeg = await sharp(bytes, { limitInputPixels: 25_000_000 }).flatten({ background: '#fff' }).jpeg({ quality: 90 }).toBuffer();
    res.attachment(jpegName(memo.image_filename, memo.id)).type('image/jpeg').send(jpeg);
  });
  return router;
}
