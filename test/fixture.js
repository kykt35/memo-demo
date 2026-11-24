import request from 'supertest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';

export const passwords = { alice: 'alice-test-password', bob: 'bob-test-password', admin: 'admin-test-password' };
export const key = 'unit-test-signing-key-only-1234567890';

export function fixture(t) {
  const db = openDatabase(':memory:', passwords);
  t.after(() => db.close());
  const storageDirectory = mkdtempSync(join(tmpdir(), 'memo-avatars-'));
  t.after(() => rmSync(storageDirectory, { recursive: true }));
  const app = createApp(db, key, storageDirectory);
  const api = request(app);
  async function login(username) {
    const result = await api.post('/api/login').send({ username, password: passwords[username] }).expect(200);
    return result.body;
  }
  return { api, app, db, login, storageDirectory };
}
