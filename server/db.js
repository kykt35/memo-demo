import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync } from 'node:crypto';

export function openDatabase(path, passwords) {
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'admin'))
      );
      CREATE TABLE IF NOT EXISTS memos (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
        title TEXT NOT NULL, body TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );
    `);
    if (db.prepare('PRAGMA user_version').get().user_version >= 1) {
      db.exec('COMMIT');
      return db;
    }
    db.exec('ALTER TABLE users ADD COLUMN avatar TEXT');
    const exists = db.prepare('SELECT id FROM users WHERE username = ?');
    const insert = db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)');
    for (const username of ['alice', 'bob', 'admin']) {
      if (exists.get(username)) continue;
      const password = passwords[username];
      if (!password) throw new Error(username + ' の初期パスワードを設定してください');
      const salt = randomBytes(16).toString('hex');
      const digest = scryptSync(password, salt, 64).toString('hex');
      insert.run(username, salt + ':' + digest, username === 'admin' ? 'admin' : 'user');
    }
    db.exec('PRAGMA user_version = 1; COMMIT');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
