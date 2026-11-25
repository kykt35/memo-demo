import React, { useEffect, useState } from 'react';

function StoredAvatar({ src, token, fallback }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    async function load() {
      const res = await fetch(src, { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal });
      if (!res.ok) return;
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }
    load().catch(() => {}); // Keep showing the initial if the image is unavailable.
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, token]);
  return url ? <img className="avatar" src={url} alt="" /> : fallback;
}

export function Avatar({ username, src, token }) {
  const fallback = <span className="avatar" aria-hidden="true">{Array.from(username)[0]?.toUpperCase()}</span>;
  if (src?.startsWith('/api/avatars/')) return <StoredAvatar key={src} src={src} token={token} fallback={fallback} />;
  return src?.startsWith('blob:') ? <img className="avatar" src={src} alt="" /> : fallback;
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('画像を読み込めませんでした。'));
    reader.readAsDataURL(file);
  });
}

export default function Profile({ initial, request, onSave, token, endpoint = 'profile', onCancel }) {
  const [username, setUsername] = useState(initial.username);
  // undefined keeps the current image; null removes it.
  const [file, setFile] = useState(undefined);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectImage(event) {
    const selected = event.target.files[0];
    event.target.value = '';
    if (!selected) return;
    setNotice('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) || selected.size > 2 * 1024 * 1024) {
      setError('2 MiB 以下の JPEG・PNG・WebP 画像を選んでください。');
      return;
    }
    setError('');
    setFile(selected);
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const data = {};
      if (username.trim() !== initial.username) data.username = username.trim();
      if (file !== undefined) data.avatar = file ? await readImage(file) : null;
      const user = await request(endpoint, { method: 'PATCH', data });
      setUsername(user.username); setFile(undefined); setNotice('プロフィールを保存しました。');
      onSave(user);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  const src = file === undefined ? initial.avatar : file && preview;
  const changed = username.trim() !== initial.username || file !== undefined;
  return <section className="panel profile">
    <form onSubmit={save}>
      <div className="preview"><Avatar username={username} src={src} token={token} /></div>
      <label>アバター画像<input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} disabled={busy} /></label>
      <small>JPEG・PNG・WebP、2 MiB まで。画像の中央を正方形に切り抜きます。</small>
      {src && <button type="button" disabled={busy} onClick={() => { setFile(initial.avatar ? null : undefined); setError(''); setNotice(''); }}>画像を外す</button>}
      <label>ユーザー名<input required disabled={busy} value={username} autoComplete="username"
        onChange={event => { setUsername(event.target.value); setNotice(''); }} /></label>
      <small>変更後のログインには、新しいユーザー名を使います。</small>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button className="primary" disabled={busy || !changed}>{busy ? '保存中…' : '保存'}</button>
      {onCancel && <button type="button" disabled={busy} onClick={onCancel}>キャンセル</button>}
    </form>
  </section>;
}
