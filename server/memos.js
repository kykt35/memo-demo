import { Router } from 'express';
import { imageFiles, memoImagePrefix } from './image-files.js';
import { encodeImage, invalidImage } from './images.js';

const columns = 'id, title, body, image, image_filename, updated_at';
const missing = res => res.status(404).json({ error: 'メモが見つかりません。' });

function fields(input, creating) {
  if (!input || !['title', 'body', 'image'].some(key => Object.hasOwn(input, key))) return null;
  let title = null;
  if (creating || Object.hasOwn(input, 'title')) {
    if (typeof input.title !== 'string') return null;
    title = input.title.trim();
    if (!title || title.length > 100) return null;
  }
  if (Object.hasOwn(input, 'body') && (typeof input.body !== 'string' || input.body.length > 5000)) return null;
  return { title, body: input.body ?? null };
}

export function memoRoutes(db, directory) {
  const router = Router();
  const files = imageFiles(directory, 'memo', memoImagePrefix);
  const list = db.prepare(`SELECT ${columns} FROM memos WHERE user_id = ? ORDER BY updated_at DESC, id DESC`);
  const find = db.prepare('SELECT image FROM memos WHERE id = ? AND user_id = ?');
  const visibleImage = db.prepare('SELECT 1 FROM memos WHERE image = ? AND user_id = ? OR ? = 1');
  const create = db.prepare(`INSERT INTO memos (title, body, image, image_filename, user_id)
    VALUES (?, ?, ?, ?, ?) RETURNING ${columns}`);
  const update = db.prepare(`UPDATE memos SET title = COALESCE(?, title), body = COALESCE(?, body),
    image = CASE WHEN ? THEN ? ELSE image END, image_filename = CASE WHEN ? THEN ? ELSE image_filename END,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id = ? AND user_id = ? RETURNING ${columns}`);
  const remove = db.prepare('DELETE FROM memos WHERE id = ? AND user_id = ? RETURNING image');

  router.get('/', (req, res) => res.json(list.all(req.user.id)));
  router.get('/images/:filename', (req, res) => {
    const { filename } = req.params;
    if (!filename || !visibleImage.get(memoImagePrefix + filename, req.user.id, Number(req.user.role === 'admin'))) {
      return res.sendStatus(404);
    }
    res.sendFile(path.join(directory, filename), { dotfiles: 'deny', cacheControl: false },(error) => {
      if (error) {
        console.error(error);
        return res.sendStatus(500);
      }
    });
  });

  async function save(req, res) {
    const creating = req.method === 'POST';
    const owner = req.user.id;
    if (!creating && !find.get(req.params.id, owner)) return missing(res);
    const values = fields(req.body, creating);
    if (!values) return res.status(400).json({ error: 'タイトルは1〜100文字、本文は5,000文字以内で入力してください。' });
    const hasImage = Object.hasOwn(req.body, 'image');
    const filename = req.body.image_filename ?? null;
    if (filename !== null && (!hasImage || req.body.image === null || typeof filename !== 'string' ||
        !filename.length || filename.length > 1024 || filename.includes('/'))) {
      return res.status(400).json({ error: '添付画像のファイル名が不正です。' });
    }
    let image = null;
    if (hasImage && req.body.image !== null) {
      let bytes;
      try {
        bytes = await encodeImage(req.body.image, { width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
      } catch {
        return res.status(400).json({ error: invalidImage });
      }
      image = files.write(bytes);
    }
    let saved, previous;
    try {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (creating) {
          saved = create.get(values.title, values.body ?? '', image, filename, owner);
        } else {
          previous = find.get(req.params.id, owner);
          saved = update.get(values.title, values.body, Number(hasImage), image, Number(hasImage), filename, req.params.id, owner);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } catch (error) {
      files.remove(image);
      throw error;
    }
    if (!saved) {
      files.remove(image);
      return missing(res);
    }
    if (hasImage) files.remove(previous?.image);
    res.status(creating ? 201 : 200).json(saved);
  }
  router.post('/', save);
  router.patch('/:id', save);
  router.delete('/:id', (req, res) => {
    const deleted = remove.get(req.params.id, req.user.id);
    if (!deleted) return missing(res);
    files.remove(deleted.image);
    res.sendStatus(204);
  });
  return router;
}
