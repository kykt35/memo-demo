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
        role TEXT NOT NULL CHECK(role IN ('user', 'admin')), avatar TEXT
      );
      CREATE TABLE IF NOT EXISTS memos (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
        title TEXT NOT NULL, body TEXT NOT NULL, image TEXT, image_filename TEXT,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );
    `);
    if (!db.prepare("SELECT 1 FROM pragma_table_info('memos') WHERE name = 'image'").get()) {
      db.exec('ALTER TABLE memos ADD COLUMN image TEXT');
    }
    if (!db.prepare("SELECT 1 FROM pragma_table_info('memos') WHERE name = 'image_filename'").get()) {
      db.exec('ALTER TABLE memos ADD COLUMN image_filename TEXT');
    }
    if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
      db.exec('COMMIT');
      return db;
    }
    const insert = db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)');
    for (const username of ['alice', 'bob', 'admin']) {
      const password = passwords[username];
      if (!password) throw new Error(username + ' の初期パスワードを設定してください');
      const salt = randomBytes(16).toString('hex');
      const digest = scryptSync(password, salt, 64).toString('hex');
      insert.run(username, salt + ':' + digest, username === 'admin' ? 'admin' : 'user');
    }
    db.exec('COMMIT');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
