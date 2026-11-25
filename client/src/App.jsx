import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';
import { api } from './api.js';
import Memos from './Memos.jsx';
import AdminUsers from './AdminUsers.jsx';
import AdminAttachments from './AdminAttachments.jsx';
import Profile, { Avatar } from './Profile.jsx';
import { readSession, writeSession } from './session.js';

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

const pages = {
  memos: { title: 'マイメモ', api: 'memos' },
  admin: { title: '管理画面', api: 'admin/users', adminOnly: true },
  'admin/attachments': { title: '管理画面', api: 'admin/attachments', adminOnly: true },
  profile: { title: 'プロフィール', api: 'profile' }
};

function Workspace({ page, session, onLogout, onProfileChange }) {
  const navigate = useNavigate();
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
    request(pages[page].api, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setEntries(rows); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [page, revision, request]);
  function logout() {
    onLogout(session, '');
    navigate('/login', { replace: true });
  }
  return <>
    <header><div className="bar"><Brand /><nav aria-label="メイン">
      <NavLink to="/memos">マイメモ</NavLink>
      {session.user.role === 'admin' && <NavLink to="/admin">管理画面</NavLink>}
    </nav><NavLink className="account" to="/profile" aria-label={session.user.username + ' のプロフィール'}>
      <Avatar username={session.user.username} src={session.user.avatar} token={session.token} /><span>{session.user.username}</span>
    </NavLink><button className="quiet" onClick={logout}>ログアウト</button></div></header>
    <main className="workspace"><h1>{pages[page].title}</h1>
      {pages[page].adminOnly && <nav className="admin-nav" aria-label="管理メニュー">
        <NavLink end to="/admin">ユーザー</NavLink><NavLink to="/admin/attachments">添付画像</NavLink>
      </nav>}
      {error ? <div role="alert">{error} <button onClick={() => { setError(''); refresh(n => n + 1); }}>再読み込み</button></div> :
        entries === null ? <p role="status">読み込み中…</p> :
        page === 'memos' ? <Memos initial={entries} request={request} token={session.token} /> :
        page === 'profile' ? <Profile initial={entries} request={request} token={session.token} onSave={user => {
          setEntries(user); onProfileChange(session, user);
        }} /> :
        page === 'admin/attachments' ? <AdminAttachments entries={entries} request={request} /> :
        <AdminUsers users={entries} request={request} token={session.token} onSave={(target, user) => {
          setEntries(rows => rows.map(row => row.id === target.id ? { ...row, ...user } : row));
          if (target.is_self) onProfileChange(session, user);
          else refresh(n => n + 1);
        }} />}
    </main>
  </>;
}

export default function App() {
  const location = useLocation();
  const [{ session, notice }, setAuth] = useState(() => ({ session: readSession(), notice: '' }));
  useLayoutEffect(() => { writeSession(session); }, [session]);
  const logout = useCallback((source, message) => {
    setAuth(current => current.session === source ? { session: null, notice: message } : current);
  }, []);
  function updateProfile(source, user) {
    setAuth(current => current.session === source ? { ...current, session: { ...source, user } } : current);
  }
  function protectedPage(page) {
    if (!session) return <Navigate to="/login" replace state={{ from: '/' + page }} />;
    if (pages[page].adminOnly && session.user.role !== 'admin') return <Navigate to="/memos" replace />;
    return <Workspace key={page} page={page} session={session} onLogout={logout} onProfileChange={updateProfile} />;
  }
  let afterLogin = '/memos';
  if (location.state?.from === '/profile') afterLogin = '/profile';
  if (location.state?.from === '/admin' && session?.user.role === 'admin') afterLogin = '/admin';
  if (location.state?.from === '/admin/attachments' && session?.user.role === 'admin') afterLogin = '/admin/attachments';
  return <Routes>
    <Route path="/" element={<Navigate to={session ? '/memos' : '/login'} replace />} />
    <Route path="/login" element={session ? <Navigate to={afterLogin} replace /> :
      <Login onLogin={next => setAuth({ session: next, notice: '' })} notice={notice} />} />
    <Route path="/memos" element={protectedPage('memos')} />
    <Route path="/admin" element={protectedPage('admin')} />
    <Route path="/admin/attachments" element={protectedPage('admin/attachments')} />
    <Route path="/profile" element={protectedPage('profile')} />
  </Routes>;
}
