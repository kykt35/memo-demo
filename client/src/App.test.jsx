import React from 'react';
import { BrowserRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App.jsx';

afterEach(() => { cleanup(); window.sessionStorage.clear(); vi.unstubAllGlobals(); });
const response = (data, status = 200) => new Response(JSON.stringify(data), { status });

function reloadPage() {
  cleanup();
  render(<BrowserRouter><App /></BrowserRouter>);
}

async function enter(role, listStatus = 200, path = '/') {
  const username = role === 'admin' ? 'admin' : 'alice';
  const member = { id: 2, username: 'bob', role: 'user', memo_count: 0, is_self: 0 };
  const fetch = vi.fn(async (path, options) => {
    if (path === '/api/login') return response({ token: 'token', user: { username, role } });
    if (path === '/api/admin/users') return response([member]);
    if (path === '/api/admin/users/2/profile' && options.method === 'PATCH') {
      member.username = JSON.parse(options.body).username;
      return response({ username: member.username, role: member.role, avatar: null });
    }
    return listStatus === 401 ? response({ error: 'ログインが必要です。' }, 401) : response([]);
  });
  vi.stubGlobal('fetch', fetch);
  window.history.replaceState(null, '', path);
  render(<BrowserRouter><App /></BrowserRouter>);
  const input = await screen.findByLabelText('ユーザー名');
  expect(window.location.pathname).toBe('/login');
  fireEvent.change(input, { target: { value: username } });
  fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'password' } });
  fireEvent.click(screen.getByRole('button', { name: 'ログイン' }));
  return fetch;
}

test('a user sees their memo screen and can log out', async () => {
  const fetch = await enter('user');
  expect(await screen.findByText('メモはまだありません。')).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith('/api/memos', expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer token' })
  }));
  expect(window.location.pathname).toBe('/memos');
  expect(screen.queryByRole('link', { name: '管理画面' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
  expect(await screen.findByLabelText('パスワード')).toBeTruthy();
  expect(window.location.pathname).toBe('/login');
});

test.each([['user', '/memos'], ['admin', '/admin']])('%s keeps the current page after reload', async (role, path) => {
  const fetch = await enter(role, 200, path);
  const content = () => role === 'admin' ? screen.findByRole('cell', { name: 'bob' }) : screen.findByText('メモはまだありません。');
  await content();
  fetch.mockClear();
  reloadPage();
  await content();
  expect(window.location.pathname).toBe(path);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([role === 'admin' ? '/api/admin/users' : '/api/memos']);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token');
  fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
  await screen.findByLabelText('パスワード');
  window.history.replaceState(null, '', path);
  reloadPage();
  await screen.findByLabelText('パスワード');
  expect(window.location.pathname).toBe('/login');
});

test('a rejected restored session is cleared before the next reload', async () => {
  const fetch = await enter('user');
  await screen.findByText('メモはまだありません。');
  fetch.mockResolvedValueOnce(response({ error: 'ログインが必要です。' }, 401));
  reloadPage();
  await screen.findByText('認証の有効期限が切れました。もう一度ログインしてください。');
  fetch.mockClear();
  reloadPage();
  await screen.findByLabelText('パスワード');
  expect(fetch).not.toHaveBeenCalled();
});

test('admin can open the user summary', async () => {
  await enter('admin');
  fireEvent.click(await screen.findByRole('link', { name: '管理画面' }));
  expect(await screen.findByRole('cell', { name: 'bob' })).toBeTruthy();
  expect(window.location.pathname).toBe('/admin');
  window.history.back();
  await screen.findByRole('heading', { name: 'マイメモ' });
  expect(window.location.pathname).toBe('/memos');
  window.history.forward();
  await screen.findByRole('cell', { name: 'bob' });
  expect(window.location.pathname).toBe('/admin');
});

test('an admin can sign in from the admin URL', async () => {
  await enter('admin', 200, '/admin');
  await screen.findByRole('cell', { name: 'bob' });
  expect(window.location.pathname).toBe('/admin');
});

test('admin can cancel or save an edit without switching accounts', async () => {
  const fetch = await enter('admin', 200, '/admin');
  fireEvent.click(await screen.findByRole('button', { name: 'bob を編集' }));
  fireEvent.change(screen.getByLabelText('ユーザー名'), { target: { value: 'discard' } });
  fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
  fireEvent.click(screen.getByRole('button', { name: 'bob を編集' }));
  expect(screen.getByLabelText('ユーザー名').value).toBe('bob');
  fireEvent.change(screen.getByLabelText('ユーザー名'), { target: { value: 'new-bob' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  expect(await screen.findByRole('cell', { name: 'new-bob' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'admin のプロフィール' })).toBeTruthy();
  expect(fetch.mock.calls.filter(([, options]) => options.method === 'PATCH')).toHaveLength(1);
});

test('a regular user who opens the admin URL only loads personal memos', async () => {
  const fetch = await enter('user', 200, '/admin');
  await screen.findByText('メモはまだありません。');
  expect(window.location.pathname).toBe('/memos');
  expect(fetch.mock.calls.some(([path]) => path === '/api/admin/users')).toBe(false);
});

test('an expired session returns to login', async () => {
  await enter('user', 401);
  expect(await screen.findByText('認証の有効期限が切れました。もう一度ログインしてください。')).toBeTruthy();
  expect(screen.getByLabelText('パスワード')).toBeTruthy();
});

test('a late save response from a previous login leaves the new session active', async () => {
  const fetch = await enter('user');
  await screen.findByText('メモはまだありません。');
  let finishSave;
  fetch.mockImplementationOnce(() => new Promise(resolve => { finishSave = resolve; }));
  fireEvent.change(screen.getByLabelText('タイトル'), { target: { value: 'メモ' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
  fireEvent.change(await screen.findByLabelText('ユーザー名'), { target: { value: 'alice' } });
  fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'password' } });
  fireEvent.click(screen.getByRole('button', { name: 'ログイン' }));
  await screen.findByText('メモはまだありません。');
  await act(async () => finishSave(response({ error: 'ログインが必要です。' }, 401)));
  expect(screen.getByRole('heading', { name: 'マイメモ' })).toBeTruthy();
});

test('admin opens the attachment list and checks current storage status on each detail visit', async () => {
  const fetch = await enter('admin', 200, '/admin');
  await screen.findByRole('cell', { name: 'bob' });
  const row = { key: 'memo-example.webp', username: 'alice', title: '講義', image_filename: '板書.png' };
  const list = '/admin/attachments';
  const detail = list + '/' + row.key;
  const image = '/api/memos/images/' + row.key;
  class TestURL extends URL {
    static createObjectURL() { return 'blob:memo-preview'; }
    static revokeObjectURL() {}
  }
  vi.stubGlobal('URL', TestURL);
  let exists = true;
  fetch.mockClear();
  fetch.mockImplementation(async url => {
    if (url === '/api' + list) return response([row]);
    if (url === '/api' + detail) return response({ ...row, exists, image: exists ? image : null });
    if (url === image) return new Response(new Blob(['preview'], { type: 'image/webp' }));
    throw new Error('unexpected URL ' + url);
  });
  fireEvent.click(screen.getByRole('link', { name: '添付画像一覧' }));
  const filename = await screen.findByRole('link', { name: '板書.png' });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api' + list]);
  expect(screen.queryByText('保存状況')).toBeNull();
  fireEvent.click(filename);
  await screen.findByText('あり');
  expect((await screen.findByRole('img', { name: '講義 の添付画像' })).getAttribute('src')).toBe('blob:memo-preview');
  expect(fetch).toHaveBeenCalledWith(image, expect.objectContaining({ headers: { Authorization: 'Bearer token' } }));
  expect(window.location.pathname).toBe(detail);
  exists = false;
  reloadPage();
  await screen.findByText('ファイルなし');
  expect(screen.queryByRole('img', { name: '講義 の添付画像' })).toBeNull();
  expect(fetch.mock.calls.filter(([url]) => url === image)).toHaveLength(1);
  fireEvent.click(screen.getByRole('link', { name: '添付画像一覧' }));
  await screen.findByRole('link', { name: '板書.png' });
  expect(window.location.pathname).toBe(list);
});

test('a regular user cannot open an attachment detail URL', async () => {
  const fetch = await enter('user', 200, '/admin/attachments/memo-example.webp');
  await screen.findByText('メモはまだありません。');
  expect(fetch.mock.calls.some(([path]) => path.startsWith('/api/admin/'))).toBe(false);
});
