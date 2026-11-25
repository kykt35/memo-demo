import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { fixture } from './fixture.js';

test('admin downloads an actual JPEG with the original stem and only the current attachment is available', async t => {
  const { api, login } = fixture(t);
  const admin = 'Bearer ' + (await login('admin')).token;
  const user = 'Bearer ' + (await login('alice')).token;
  const list = '/api/admin/attachments';
  await api.get(list).expect(401);
  await api.get(list).set('Authorization', user).expect(403);
  await api.get(list).set('Authorization', admin).expect(200, []);
  const png = await sharp({ create: { width: 21, height: 13, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const image = 'data:image/png;base64,' + png.toString('base64');
  const memo = (await api.post('/api/memos').set('Authorization', user)
    .send({ title: '写真', image, image_filename: '講義.写真 (1).PNG' }).expect(201)).body;
  const entry = (await api.get(list).set('Authorization', admin).expect(200)).body[0];
  assert.equal(entry.username, 'alice');
  assert.equal(entry.downloadName, '講義.写真 (1).jpg');
  const url = list + '/' + entry.key;
  await api.get(url).expect(401);
  await api.get(url).set('Authorization', user).expect(403);
  const result = await api.get(url).set('Authorization', admin).expect(200).expect('Content-Type', 'image/jpeg');
  assert.ok(decodeURIComponent(result.headers['content-disposition']).includes(entry.downloadName));
  const { format, width, height } = await sharp(result.body).metadata();
  assert.deepEqual([format, width, height], ['jpeg', 21, 13]);
  const pixels = await sharp(result.body).raw().toBuffer();
  assert.deepEqual(Array.from(pixels.subarray(0, 3)), [255, 255, 255]);
  await api.get(memo.image).set('Authorization', user).expect(200).expect('Content-Type', 'image/webp');
  await api.patch('/api/memos/' + memo.id).set('Authorization', user).send({ image }).expect(200);
  await api.get(url).set('Authorization', admin).expect(404);
  const [unnamed] = (await api.get(list).set('Authorization', admin)).body;
  assert.equal(unnamed.downloadName, 'memo-' + memo.id + '.jpg');
  await api.delete('/api/memos/' + memo.id).set('Authorization', user).expect(204);
  await api.get(list + '/' + unnamed.key).set('Authorization', admin).expect(404);
});
