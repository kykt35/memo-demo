import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture, passwords, key } from './fixture.js';
import { openDatabase } from '../server/db.js';
import { authenticate } from '../server/auth.js';

test('login issues a one-hour token and authenticates the database user', async t => {
  const { api, app, db, login } = fixture(t);
  app.get('/probe', authenticate(db, key), (req, res) => res.json(req.user));
  const { token, user } = await login('alice');
  assert.deepEqual(user, { username: 'alice', role: 'user', avatar: null });
  const claims = jwt.verify(token, key);
  assert.equal(claims.exp - claims.iat, 3600);
  await api.get('/probe').set('Authorization', 'Bearer ' + token).expect(200);
  for (const bad of [null, jwt.sign({ sub: claims.sub }, 'another-key', { expiresIn: '1h' }), jwt.sign({ sub: claims.sub }, key, { expiresIn: -1 })]) {
    const req = api.get('/probe');
    if (bad) req.set('Authorization', 'Bearer ' + bad);
    await req.expect(401);
  }
  await api.post('/api/login').send({ username: 'alice', password: 'incorrect' }).expect(401);
});

test('issued tokens include the account username and boolean admin flag', async t => {
  const { login } = fixture(t);
  for (const [username, isAdmin] of [['alice', false], ['bob', false], ['admin', true]]) {
    const { token } = await login(username);
    const claims = jwt.verify(token, key);
    assert.equal(claims.username, username);
    assert.equal(claims.isAdmin, isAdmin);
  }
});

test('reopening the database preserves seeded credentials', t => {
  const dir = mkdtempSync(join(tmpdir(), 'memo-db-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, 'test.sqlite');
  const first = openDatabase(path, passwords);
  const sql = 'SELECT username, password_hash FROM users ORDER BY id';
  const before = first.prepare(sql).all();
  first.close();
  assert.equal(before.length, 3);
  assert.ok(before.every(row => row.password_hash !== passwords[row.username]));
  const second = openDatabase(path, { ...passwords, alice: 'changed' });
  try { assert.deepEqual(second.prepare(sql).all(), before); } finally { second.close(); }
});
