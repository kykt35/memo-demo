import express from 'express';
import { profileRoutes } from './profile.js';
import { adminAttachments } from './admin-attachments.js';

export function adminRoutes(db, storage, directory) {
  const router = express.Router();
  const summary = db.prepare(`
    SELECT users.id, users.username, users.role, users.avatar, COUNT(memos.id) AS memo_count,
           users.id = ? AS is_self
    FROM users LEFT JOIN memos ON memos.user_id = users.id
    GROUP BY users.id ORDER BY users.username
  `);
  router.use((req, res, next) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: '管理者権限が必要です。' });
    next();
  });
  router.get('/users', (req, res) => res.json(summary.all(req.user.id)));
  router.use('/attachments', adminAttachments(db, directory));
  router.use('/users/:userId/profile', profileRoutes(db, storage));
  return router;
}
