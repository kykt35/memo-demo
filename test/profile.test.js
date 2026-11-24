import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { fixture, passwords } from './fixture.js';
import { openDatabase } from '../server/db.js';

test('profile updates preserve ownership, credentials and role, and support replacing and removing a photo', async t => {
  const { api, login } = fixture(t);
  const { token } = await login('alice');
  const auth = 'Bearer ' + token;
  const patch = data => api.patch('/api/profile').set('Authorization', auth).send(data);
  await api.patch('/api/profile').send({ username: 'new' }).expect(401);
  await api.post('/api/memos').set('Authorization', auth).send({ title: '既存メモ' }).expect(201);
  const picture = async color => {
    const png = await sharp({ create: { width: 30, height: 40, channels: 3, background: color } }).png().toBuffer();
    return 'data:image/png;base64,' + png.toString('base64');
  };
  const first = await patch({ username: 'あおい', avatar: await picture('green'), role: 'admin', id: 2 }).expect(200);
  assert.equal(first.body.role, 'user');
  assert.equal(first.body.username, 'あおい');
  assert.match(first.body.avatar, /^data:image\/webp;base64,/);
  const { width, height } = await sharp(Buffer.from(first.body.avatar.split(',')[1], 'base64')).metadata();
  assert.equal(width, 128);
  assert.equal(height, 128);
  await patch({ username: 'bob', avatar: null }).expect(409);
  await patch({ username: '   ' }).expect(400);
  await patch({ username: '変更失敗', avatar: 'data:image/png;base64,YWJj' }).expect(400);
  await api.get('/api/profile').set('Authorization', auth).expect(200, first.body);
  await api.post('/api/login').send({ username: 'alice', password: passwords.alice }).expect(401);
  const fresh = await api.post('/api/login').send({ username: 'あおい', password: passwords.alice }).expect(200);
  assert.deepEqual(fresh.body.user, first.body);
  const memos = await api.get('/api/memos').set('Authorization', 'Bearer ' + fresh.body.token).expect(200);
  assert.equal(memos.body[0].title, '既存メモ');
  const other = await login('bob');
  assert.equal(other.user.avatar, null);
  const admin = await login('admin');
  const summary = await api.get('/api/admin/users').set('Authorization', 'Bearer ' + admin.token).expect(200);
  assert.equal(summary.body.find(row => row.username === 'あおい').avatar, first.body.avatar);
  const next = await patch({ avatar: await picture('red') }).expect(200);
  assert.notEqual(next.body.avatar, first.body.avatar);
  await patch({ avatar: null }).expect(200, { username: 'あおい', role: 'user', avatar: null });
});

test('existing databases gain avatars and reopening keeps renamed seed accounts', t => {
  const dir = mkdtempSync(join(tmpdir(), 'memo-profile-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, 'memos.sqlite');
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL);
    INSERT INTO users VALUES (7, 'alice', 'existing hash', 'user');`);
  old.close();
  const db = openDatabase(path, passwords);
  assert.equal(db.prepare('SELECT avatar FROM users WHERE id=7').get().avatar, null);
  db.prepare('UPDATE users SET username=? WHERE id=7').run('new-alice');
  db.close();
  const reopened = openDatabase(path, {});
  try {
    assert.equal(reopened.prepare("SELECT password_hash FROM users WHERE username='new-alice'").get().password_hash, 'existing hash');
    assert.equal(reopened.prepare("SELECT id FROM users WHERE username='alice'").get(), undefined);
    assert.equal(reopened.prepare('SELECT COUNT(*) AS count FROM users').get().count, 3);
  } finally { reopened.close(); }
});
