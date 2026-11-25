import express from 'express';
import { encodeImage, invalidImage } from './images.js';

export function profileRoutes(db, storage) {
  const router = express.Router({ mergeParams: true });
  const get = db.prepare('SELECT username, role, avatar FROM users WHERE id = ?');
  router.use((req, res, next) => {
    const id = req.params.userId ?? req.user.id;
    const profile = get.get(id);
    if (!profile) return res.status(404).json({ error: 'ユーザーが見つかりません。' });
    res.locals.profileId = id;
    res.locals.profile = profile;
    next();
  });
  router.get('/', (_req, res) => res.json(res.locals.profile));
  router.patch('/', express.json({ limit: '3mb' }), async (req, res) => {
    const data = req.body ?? {};
    const hasName = Object.hasOwn(data, 'username');
    const hasAvatar = Object.hasOwn(data, 'avatar');
    if (!hasName && !hasAvatar) return res.status(400).json({ error: '変更する項目を指定してください。' });
    let name = null;
    if (hasName) {
      name = typeof data.username === 'string' ? data.username.trim() : '';
      if (!/^[\p{L}\p{M}\p{N}_.-]{1,32}$/u.test(name)) {
        return res.status(400).json({ error: 'ユーザー名は文字・数字・「_」「.」「-」で1〜32文字にしてください。' });
      }
    }
    let avatar = null;
    if (hasAvatar && data.avatar !== null) {
      try { avatar = await encodeImage(data.avatar, { width: 128, height: 128, fit: 'cover' }); }
      catch { return res.status(400).json({ error: invalidImage }); }
    }
    try {
      res.json(storage.updateProfile(res.locals.profileId, name, hasAvatar ? avatar : undefined));
    } catch (error) {
      if (error.errcode !== 2067) throw error;
      res.status(409).json({ error: 'このユーザー名はすでに使われています。' });
    }
  });
  return router;
}
