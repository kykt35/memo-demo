import express from 'express';
import sharp from 'sharp';

const maxBytes = 2 * 1024 * 1024;
const invalidImage = '2 MiB 以下の JPEG・PNG・WebP 画像を選んでください。';

async function thumbnail(value) {
  if (typeof value !== 'string') throw new Error(invalidImage);
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error(invalidImage);
  const input = Buffer.from(match[2], 'base64');
  if (input.length > maxBytes) throw new Error(invalidImage);
  const image = sharp(input, { limitInputPixels: 25_000_000 });
  if ((await image.metadata()).format !== match[1]) throw new Error(invalidImage);
  return image.rotate().resize(128, 128, { fit: 'cover' }).webp().toBuffer();
}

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
      try { avatar = await thumbnail(data.avatar); }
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
