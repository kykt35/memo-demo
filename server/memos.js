import { Router } from 'express';

const columns = 'id, title, body, updated_at';
const missing = res => res.status(404).json({ error: 'メモが見つかりません。' });

function fields(input, current = { body: '' }) {
  if (!input || (!Object.hasOwn(input, 'title') && !Object.hasOwn(input, 'body'))) return null;
  const title = Object.hasOwn(input, 'title') ? input.title : current.title;
  const body = Object.hasOwn(input, 'body') ? input.body : current.body;
  if (typeof title !== 'string' || typeof body !== 'string') return null;
  const trimmed = title.trim();
  if (!trimmed || trimmed.length > 100 || body.length > 5000) return null;
  return { title: trimmed, body };
}

export function memoRoutes(db) {
  const router = Router();
  const list = db.prepare(`SELECT ${columns} FROM memos WHERE user_id = ? ORDER BY updated_at DESC, id DESC`);
  const find = db.prepare(`SELECT ${columns} FROM memos WHERE id = ? AND user_id = ?`);
  const create = db.prepare(`INSERT INTO memos (title, body, user_id) VALUES (?, ?, ?) RETURNING ${columns}`);
  const update = db.prepare(`UPDATE memos SET title = ?, body = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id = ? AND user_id = ? RETURNING ${columns}`);
  const remove = db.prepare('DELETE FROM memos WHERE id = ? AND user_id = ?');
  const invalid = res => res.status(400).json({ error: 'タイトルは1〜100文字、本文は5,000文字以内で入力してください。' });
  router.get('/', (req, res) => res.json(list.all(req.user.id)));
  router.post('/', (req, res) => {
    const values = fields(req.body);
    if (!values) return invalid(res);
    res.status(201).json(create.get(values.title, values.body, req.user.id));
  });
  router.patch('/:id', (req, res) => {
    const memo = find.get(req.params.id, req.user.id);
    if (!memo) return missing(res);
    const values = fields(req.body, memo);
    if (!values) return invalid(res);
    res.json(update.get(values.title, values.body, memo.id, req.user.id));
  });
  router.delete('/:id', (req, res) => {
    if (!remove.run(req.params.id, req.user.id).changes) return missing(res);
    res.sendStatus(204);
  });
  return router;
}
