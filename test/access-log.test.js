import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';

test('access log records the response and omits query, body and authorization header', async t => {
  const { api } = fixture(t);
  const log = t.mock.method(console, 'info', () => {});
  await api.post('/api/login?demo=query-value')
    .set('Authorization', 'Bearer header-value')
    .send({ username: 'alice', password: 'body-value' })
    .expect(401);
  assert.equal(log.mock.callCount(), 1);
  const [line] = log.mock.calls[0].arguments;
  assert.match(line, /^\S+Z POST \/api\/login 401 \d+\.\dms$/);
});
