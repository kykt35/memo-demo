import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, unlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { fixture } from './fixture.js';

test('memo attachments are private and follow the memo lifecycle', async t => {
  const { api, login, storageDirectory } = fixture(t);
  const alice = 'Bearer ' + (await login('alice')).token;
  const bob = 'Bearer ' + (await login('bob')).token;
  const admin = 'Bearer ' + (await login('admin')).token;
  const png = await sharp({ create: { width: 1800, height: 900, channels: 3, background: 'green' } }).png().toBuffer();
  const image = 'data:image/png;base64,' + png.toString('base64');
  const filename = '講義 資料 (1).PNG';
  const created = await api.post('/api/memos').set('Authorization', alice).send({ title: '写真', image, image_filename: filename }).expect(201);
  assert.equal(created.body.image_filename, filename);
  const item = '/api/memos/' + created.body.id;
  const patch = data => api.patch(item).set('Authorization', alice).send(data);
  const src = created.body.image;
  const file = await api.get(src).set('Authorization', alice).expect('Content-Type', 'image/webp').expect(200);
  const { width, height } = await sharp(file.body).metadata();
  assert.deepEqual([width, height], [1600, 800]);
  await api.get(src).expect(401);
  for (const auth of [bob, admin]) {
    await api.get(src).set('Authorization', auth).expect(404);
    await api.patch(item).set('Authorization', auth).send({ image: null }).expect(404);
  }
  await api.get('/api/avatars/' + basename(src)).set('Authorization', admin).expect(404);
  const edited = await patch({ title: '編集' }).expect(200);
  assert.equal(edited.body.image, src);
  assert.equal(edited.body.image_filename, filename);
  await patch({ image: 'data:image/png;base64,YWJj' }).expect(400);
  assert.equal((await api.get('/api/memos').set('Authorization', alice)).body[0].image, src);
  const replaced = await patch({ image, image_filename: '差し替え.png' }).expect(200);
  assert.equal((await api.get('/api/memos').set('Authorization', alice)).body[0].image_filename, '差し替え.png');
  assert.notEqual(replaced.body.image, src);
  assert.deepEqual(readdirSync(storageDirectory), [basename(replaced.body.image)]);
  await api.get(src).set('Authorization', alice).expect(404);
  const cleared = await patch({ image: null }).expect(200);
  assert.equal(cleared.body.image, null);
  assert.equal(cleared.body.image_filename, null);
  assert.deepEqual(readdirSync(storageDirectory), []);
  await patch({ image }).expect(200);
  await api.delete(item).set('Authorization', alice).expect(204);
  assert.deepEqual(readdirSync(storageDirectory), []);
});

test('users manage only their own memos and admin counts include empty accounts', async t => {
  const { api, login } = fixture(t);
  const [alice, bob, admin] = await Promise.all(['alice', 'bob', 'admin'].map(login));
  const as = (req, account) => req.set('Authorization', 'Bearer ' + account.token);
  const list = '/api/memos';
  await api.get(list).expect(401);
  const created = await as(api.post(list), alice).send({ title: ' 講義 ', body: '', user_id: 2 }).expect(201);
  const item = list + '/' + created.body.id;
  assert.equal(created.body.title, '講義');
  await as(api.patch(item), alice).send({ body: '更新内容' }).expect(200);
  const entries = await as(api.get(list), alice).expect(200);
  assert.equal(entries.body[0].body, '更新内容');
  assert.equal(entries.body[0].title, '講義');
  await as(api.get(list), bob).expect(200, []);
  const missing = await as(api.delete(list + '/9999'), bob).expect(404);
  await as(api.patch(item), bob).send({ title: '別のメモ' }).expect(404, missing.body);
  await as(api.delete(item), bob).expect(404, missing.body);
  await as(api.get('/api/admin/users'), alice).expect(403);
  const counts = async () => (await as(api.get('/api/admin/users'), admin).expect(200)).body;
  assert.deepEqual((await counts()).map(u => [u.username, u.memo_count]), [['admin', 0], ['alice', 1], ['bob', 0]]);
  await as(api.delete(item), alice).expect(204);
  assert.ok((await counts()).every(u => u.memo_count === 0));
  const replacement = await as(api.post(list), alice).send({ title: '次のメモ' }).expect(201);
  assert.notEqual(replacement.body.id, created.body.id);
  await as(api.delete(item), alice).expect(404);
});

test('validates title and body on create and patch', async t => {
  const { api, login } = fixture(t);
  const auth = 'Bearer ' + (await login('alice')).token;
  const post = data => api.post('/api/memos').set('Authorization', auth).send(data);
  const title = 'あ'.repeat(100);
  const body = 'い'.repeat(5000);
  const valid = await post({ title, body }).expect(201);
  for (const payload of [{ title: ' ' }, { title: title + 'あ' }, { title: 42 }, { title, body: null }, { title, body: body + 'い' }]) {
    await post(payload).expect(400);
    await api.patch('/api/memos/' + valid.body.id).set('Authorization', auth).send(payload).expect(400);
  }
});

test('admin attachment status checks the stored file on every request', async t => {
  const { api, login, storageDirectory } = fixture(t);
  const admin = 'Bearer ' + (await login('admin')).token;
  const alice = 'Bearer ' + (await login('alice')).token;
  const endpoint = '/api/admin/attachment-status';
  const check = () => api.get(endpoint).set('Authorization', admin);
  await api.get(endpoint).expect(401);
  await api.get(endpoint).set('Authorization', alice).expect(403);
  const post = data => api.post('/api/memos').set('Authorization', alice).send(data).expect(201);
  await post({ title: '本文のみ' });
  await check().expect(200, []);
  const png = await sharp({ create: { width: 5, height: 5, channels: 3, background: 'red' } }).png().toBuffer();
  const upload = await post({ title: '講義', image: 'data:image/png;base64,' + png.toString('base64'), image_filename: '板書.png' });
  const row = { id: upload.body.id, username: 'alice', title: '講義', image_filename: '板書.png' };
  await check().expect(200, [{ ...row, exists: true }]);
  unlinkSync(join(storageDirectory, basename(upload.body.image)));
  await check().expect(200, [{ ...row, exists: false }]);
});

test('attachment list contains metadata and detail checks only the selected upload', async t => {
  const { api, login, storageDirectory } = fixture(t);
  const admin = 'Bearer ' + (await login('admin')).token;
  const alice = 'Bearer ' + (await login('alice')).token;
  const list = '/api/admin/attachments';
  const get = url => api.get(url).set('Authorization', admin);
  await get(list).expect(200, []);
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'green' } }).png().toBuffer();
  const data = { title: '講義', image: 'data:image/png;base64,' + png.toString('base64'), image_filename: '板書.png' };
  const upload = await api.post('/api/memos').set('Authorization', alice).send(data).expect(201);
  const key = basename(upload.body.image);
  const meta = { username: 'alice', title: data.title, image_filename: data.image_filename };
  const rows = [{ ...meta, id: upload.body.id, key }];
  const detail = list + '/' + key;
  for (const url of [list, detail]) {
    await api.get(url).expect(401);
    await api.get(url).set('Authorization', alice).expect(403);
  }
  await get(list).expect(200, rows);
  await get(detail).expect(200, { ...meta, exists: true });
  unlinkSync(join(storageDirectory, key));
  await get(list).expect(200, rows);
  await get(detail).expect(200, { ...meta, exists: false });
  await api.patch('/api/memos/' + upload.body.id).set('Authorization', alice).send(data).expect(200);
  await get(detail).expect(404);
});
