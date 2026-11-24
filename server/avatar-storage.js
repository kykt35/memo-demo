import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const prefix = '/api/avatars/';
const filePattern = /^avatar-[0-9a-f-]{36}\.webp$/;
const legacyPrefix = 'data:image/webp;base64,';

export function avatarStorage(db, directory) {
  mkdirSync(directory, { recursive: true });

  function remove(url) {
    if (!url?.startsWith(prefix)) return;
    const filename = url.slice(prefix.length);
    if (!filePattern.test(filename)) return;
    try { rmSync(join(directory, filename), { force: true }); }
    catch (error) { console.error('アバターファイルの削除に失敗しました', error.code); }
  }

  function write(bytes) {
    const filename = 'avatar-' + randomUUID() + '.webp';
    const url = prefix + filename;
    try {
      writeFileSync(join(directory, filename), bytes, { flag: 'wx', flush: true });
    } catch (error) {
      if (error.code !== 'EEXIST') remove(url);
      throw error;
    }
    return url;
  }

  // Each successful row can be skipped if startup is interrupted and retried.
  const legacy = db.prepare('SELECT id FROM users WHERE avatar LIKE ?').all(legacyPrefix + '%');
  const current = db.prepare('SELECT avatar FROM users WHERE id = ?');
  const migrate = db.prepare('UPDATE users SET avatar = ? WHERE id = ? AND avatar = ?');
  for (const { id } of legacy) {
    const old = current.get(id)?.avatar;
    if (!old?.startsWith(legacyPrefix)) continue;
    const url = write(Buffer.from(old.slice(legacyPrefix.length), 'base64'));
    try {
      if (!migrate.run(url, id, old).changes) remove(url);
    } catch (error) {
      remove(url);
      throw error;
    }
  }

  const update = db.prepare(`
    UPDATE users SET username = COALESCE(?, username), avatar = CASE WHEN ? THEN ? ELSE avatar END
    WHERE id = ? RETURNING username, role, avatar
  `);
  function updateProfile(id, name, bytes) {
    if (bytes === undefined) return update.get(name, 0, null, id);
    const url = bytes === null ? null : write(bytes);
    let previous, user;
    try {
      db.exec('BEGIN IMMEDIATE');
      try {
        previous = current.get(id).avatar;
        user = update.get(name, 1, url, id);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } catch (error) {
      remove(url);
      throw error;
    }
    remove(previous);
    return user;
  }

  const permitted = db.prepare('SELECT id FROM users WHERE avatar = ? AND (id = ? OR ? = 1)');
  function serve(req, res) {
    const url = req.params.filename === 'me' ? current.get(req.user.id)?.avatar : prefix + req.params.filename;
    const filename = url?.slice(prefix.length);
    if (!filePattern.test(filename) || !permitted.get(url, req.user.id, Number(req.user.role === 'admin'))) {
      return res.sendStatus(404);
    }
    res.sendFile(filename, { root: directory });
  }
  return { updateProfile, serve };
}
