import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App.jsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const response = (data, status = 200) => new Response(JSON.stringify(data), { status });

async function enter(role, listStatus = 200) {
  const username = role === 'admin' ? 'admin' : 'alice';
  const fetch = vi.fn(async path => {
    if (path === '/api/login') return response({ token: 'token', user: { username, role } });
    if (path === '/api/admin/users') return response([{ username: 'bob', role: 'user', memo_count: 0 }]);
    return listStatus === 401 ? response({ error: 'ログインが必要です。' }, 401) : response([]);
  });
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  fireEvent.change(screen.getByLabelText('ユーザー名'), { target: { value: username } });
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
  expect(screen.queryByRole('button', { name: '管理画面' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
  expect(screen.getByLabelText('パスワード')).toBeTruthy();
});

test('admin can open the user summary', async () => {
  await enter('admin');
  fireEvent.click(await screen.findByRole('button', { name: '管理画面' }));
  expect(await screen.findByRole('cell', { name: 'bob' })).toBeTruthy();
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
  fireEvent.change(screen.getByLabelText('ユーザー名'), { target: { value: 'alice' } });
  fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'password' } });
  fireEvent.click(screen.getByRole('button', { name: 'ログイン' }));
  await screen.findByText('メモはまだありません。');
  await act(async () => finishSave(response({ error: 'ログインが必要です。' }, 401)));
  expect(screen.getByRole('heading', { name: 'マイメモ' })).toBeTruthy();
});
