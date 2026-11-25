import jwt from 'jsonwebtoken';
import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const unauthorized = res => res.status(401).json({ error: 'ログインが必要です。' });

export function login(db, key) {
  const find = db.prepare('SELECT * FROM users WHERE username = ?');
  return async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'ユーザー名とパスワードを入力してください。' });
    }
    const user = find.get(username);
    if (!user) {
      return res.status(401).json({ error: 'ユーザーが存在しません。' });
    }
    const [salt, hash] = user.password_hash.split(':');
    const digest = await derive(password, salt, 64);
    if (!timingSafeEqual(digest, Buffer.from(hash, 'hex'))) {
      return res.status(401).json({ error: 'パスワードが違います。' });
    }
    const payload = { username: user.username, role: user.role };
    const token = jwt.sign(payload, key, { subject: String(user.id), algorithm: 'HS256', expiresIn: '1h' });
    res.json({ token, user: { username: user.username, role: user.role, avatar: user.avatar } });
  };
}

export function authenticate(db, key) {
  const find = db.prepare('SELECT id, username, role FROM users WHERE id = ?');
  return (req, res, next) => {
    const match = /^Bearer ([^ ]+)$/i.exec(req.get('Authorization') ?? '');
    if (!match) return unauthorized(res);
    let decoded;
    try {
      decoded = jwt.decode(match[1]);
      // console.log(decoded);
      if (typeof decoded.sub !== 'string' || !Number.isInteger(decoded.exp)) throw new Error('Invalid token');
      req.user = find.get(decoded.sub);
      // console.log(req.user);
      if (!req.user) return unauthorized(res);
      next();
    } catch {
      console.log('error');
      return unauthorized(res);
    }
  };
}
