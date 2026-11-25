import express from 'express';
import { profileRoutes } from './profile.js';

export function adminRoutes(db, storage, memoFiles) {
  const router = express.Router();
  const summary = db.prepare(`
    SELECT users.id, users.username, users.role, users.avatar, COUNT(memos.id) AS memo_count,
           users.id = ? AS is_self
    FROM users LEFT JOIN memos ON memos.user_id = users.id
    GROUP BY users.id ORDER BY users.username
  `);
  const attachments = db.prepare(`
    SELECT memos.id, users.username, memos.title, memos.image_filename, memos.image
    FROM memos JOIN users ON users.id = memos.user_id
    WHERE memos.image IS NOT NULL ORDER BY users.username, memos.id
  `);
  router.use((req, res, next) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: '管理者権限が必要です。' });
    next();
  });
  router.get('/users', (req, res) => res.json(summary.all(req.user.id)));
  router.get('/attachment-status', async (_req, res) => {
    const rows = attachments.all();
    if (!rows.length) return res.json([]);
    const urls = await memoFiles.storedUrls();
    res.json(rows.map(({ image, ...memo }) => ({ ...memo, exists: urls.has(image) })));
  });
  router.use('/users/:userId/profile', profileRoutes(db, storage));
  return router;
}
