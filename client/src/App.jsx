import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Memos from './Memos.jsx';

function Brand() {
  return <span className="brand"><span aria-hidden="true" className="book-icon" />メモ帳</span>;
}

function Login({ onLogin, notice }) {
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try { onLogin(await api('login', { method: 'POST', data })); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <main className="login-page">
    <section className="login-sheet">
      <Brand />
      <h1>ログイン</h1>
      <form onSubmit={submit}>
        <label>ユーザー名<input name="username" autoComplete="username" autoCapitalize="none" required /></label>
        <label>パスワード<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'ログイン中…' : 'ログイン'}</button>
      </form>
    </section>
  </main>;
}

function Workspace({ session, onLogout }) {
  const [page, setPage] = useState('memos');
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const request = useCallback(async (path, options) => {
    try { return await api(path, { ...options, token: session.token }); }
    catch (e) {
      if (e.status === 401) onLogout(session, '認証の有効期限が切れました。もう一度ログインしてください。');
      throw e;
    }
  }, [session, onLogout]);
  useEffect(() => {
    const controller = new AbortController();
    request(page === 'memos' ? 'memos' : 'admin/users', { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setEntries(rows); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [page, revision, request]);
  function switchPage(next) {
    if (next === page) return;
    setEntries(null); setError(''); setPage(next);
  }
  return <>
    <header><div className="bar"><Brand /><nav aria-label="メイン">
      <button aria-current={page === 'memos' ? 'page' : undefined} onClick={() => switchPage('memos')}>マイメモ</button>
      {session.user.role === 'admin' && <button aria-current={page === 'admin' ? 'page' : undefined} onClick={() => switchPage('admin')}>管理画面</button>}
    </nav><span className="username">{session.user.username}</span><button className="quiet" onClick={() => onLogout(session, '')}>ログアウト</button></div></header>
    <main className="workspace"><h1>{page === 'memos' ? 'マイメモ' : '管理画面'}</h1>
      {error ? <div role="alert">{error} <button onClick={() => { setError(''); refresh(n => n + 1); }}>再読み込み</button></div> :
        entries === null ? <p role="status">読み込み中…</p> :
        page === 'memos' ? <Memos initial={entries} request={request} /> :
        <section className="panel"><h2>ユーザー別のメモ件数</h2>
          <table><thead><tr><th>ユーザー名</th><th>権限</th><th>メモ件数</th></tr></thead>
          <tbody>{entries.map(row => <tr key={row.username}><td>{row.username}</td><td>{row.role === 'admin' ? '管理者' : '一般'}</td><td>{row.memo_count}</td></tr>)}</tbody></table>
        </section>}
    </main>
  </>;
}

export default function App() {
  const [{ session, notice }, setAuth] = useState({ session: null, notice: '' });
  const logout = useCallback((source, message) => {
    setAuth(current => current.session === source ? { session: null, notice: message } : current);
  }, []);
  return session ? <Workspace session={session} onLogout={logout} /> :
    <Login onLogin={next => setAuth({ session: next, notice: '' })} notice={notice} />;
}
