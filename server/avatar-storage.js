import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import path from 'node:path';

const prefix = '/api/avatars/';
const filePattern = /^avatar-[0-9a-f-]{36}\.webp$/;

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

  const current = db.prepare('SELECT avatar FROM users WHERE id = ?');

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

  const permitted = db.prepare('SELECT id FROM users WHERE avatar = ? AND id = ? OR ? = 1');
  function serve(req, res) {
    const { filename } = req.params;
    if (!filename || !permitted.get(prefix + filename, req.user.id, Number(req.user.role === 'admin'))) {
      console.log('404 not found', {filename});
      return res.sendStatus(404);
    }
    // console.log(directory + filename);
    const filePath = path.join(directory, filename)
    res.sendFile(filePath, { dotfiles: 'deny' }, (err) => {
      if (err) {
        console.error('File not found', err);
        res.sendStatus(404);
      }
    });
  }
  return { updateProfile, serve };
}
