import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';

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
