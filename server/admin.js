import express from 'express';
import { join } from 'node:path';
import { memoImagePrefix, validImageFilename } from './image-files.js';
import { profileRoutes } from './profile.js';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

export function adminRoutes(db, storage, directory) {
  const router = express.Router();
  const summary = db.prepare(`
    SELECT users.id, users.username, users.role, users.avatar, COUNT(memos.id) AS memo_count,
           users.id = ? AS is_self
    FROM users LEFT JOIN memos ON memos.user_id = users.id
    GROUP BY users.id ORDER BY users.username
  `);
  const attachmentQuery = `
    SELECT memos.id, users.username, memos.title, memos.image_filename, memos.image
    FROM memos JOIN users ON users.id = memos.user_id
    WHERE memos.image IS NOT NULL
  `;
  const attachments = db.prepare(attachmentQuery + ' ORDER BY users.username, memos.id');
  const findAttachment = db.prepare(attachmentQuery + ' AND memos.image = ?');
  router.use((req, res, next) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: '管理者権限が必要です。' });
    next();
  });
  router.get('/users', (req, res) => res.json(summary.all(req.user.id)));
  router.get('/attachments', (_req, res) => {
    res.json(attachments.all().map(({ image, ...memo }) => ({ ...memo, key: image.slice(memoImagePrefix.length) })));
  });
  router.get('/attachments/:key', async (req, res) => {
    const { key } = req.params;
    const row = validImageFilename(key, 'memo') && findAttachment.get(memoImagePrefix + key);
    // if (!row) return res.status(404).json({ error: '添付画像の登録が見つかりません。' });
    let exists = true;
    try { await execAsync(`test -f "${join(directory, key)}"`); }
    catch (error) {
      console.error(error);
      if (error.code !== 1) throw error;
      exists = false;
    }
    res.json({ username: row.username, title: row.title, image_filename: row.image_filename, exists });
  });
  router.use('/users/:userId/profile', profileRoutes(db, storage));
  return router;
}
