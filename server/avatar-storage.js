import { imageFiles } from './image-files.js';
const prefix = '/api/avatars/';

export function avatarStorage(db, directory) {
  const { valid, write, remove } = imageFiles(directory, 'avatar', prefix);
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

  const permitted = db.prepare('SELECT id FROM users WHERE avatar = ? AND (id = ? OR ? = 1)');
  function serve(req, res) {
    const { filename } = req.params;
    if (!valid(filename) || !permitted.get(prefix + filename, req.user.id, Number(req.user.role === 'admin'))) {
      return res.sendStatus(404);
    }
    res.sendFile(filename, { root: directory, dotfiles: 'deny' });
  }
  return { updateProfile, serve };
}
