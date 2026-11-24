import React, { useState } from 'react';

const empty = { title: '', body: '' };
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' });
export default function Memos({ initial, request }) {
  const [rows, setRows] = useState(initial);
  const [id, setId] = useState(null);
  const [draft, setDraft] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function reset() { setId(null); setDraft(empty); }
  async function save(event) {
    event.preventDefault();
    setError('');
    if (!draft.title.trim()) { setError('タイトルを入力してください。'); return; }
    setBusy(true);
    try {
      const saved = await request(id ? 'memos/' + id : 'memos', { method: id ? 'PATCH' : 'POST', data: draft });
      setRows(current => [saved, ...current.filter(row => row.id !== saved.id)]
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id));
      reset();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function remove(row) {
    if (!window.confirm('「' + row.title + '」を削除しますか？')) return;
    setError(''); setBusy(true);
    try {
      await request('memos/' + row.id, { method: 'DELETE' });
      setRows(current => current.filter(item => item.id !== row.id));
      if (row.id === id) reset();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function edit(row) {
    setError(''); setId(row.id); setDraft({ title: row.title, body: row.body });
    document.getElementById('memo-title')?.focus();
  }
  return <div className="columns">
    <section className="panel editor"><h2>{id ? 'メモを編集' : '新しいメモ'}</h2>
      <form onSubmit={save}>
        <label>タイトル<input id="memo-title" value={draft.title} maxLength={100} required disabled={busy}
          onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
        <label>本文<textarea rows={6} value={draft.body} maxLength={5000} disabled={busy}
          onChange={e => setDraft({ ...draft, body: e.target.value })} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="actions"><button className="primary" disabled={busy}>保存</button>
          {id && <button type="button" disabled={busy} onClick={() => { setError(''); reset(); }}>キャンセル</button>}
        </div>
      </form>
    </section>
    <section className="panel"><h2>メモ一覧 <span className="count">{rows.length} 件</span></h2>
      {!rows.length && <p className="empty">メモはまだありません。</p>}
      {rows.map(row => <article key={row.id}>
        <time dateTime={row.updated_at}>{dateFormat.format(new Date(row.updated_at))}</time>
        <h3>{row.title}</h3>{row.body && <p className="body">{row.body}</p>}
        <div className="actions"><button disabled={busy} onClick={() => edit(row)}>編集</button>
          <button className="danger" disabled={busy} onClick={() => remove(row)}>削除</button></div>
      </article>)}
    </section>
  </div>;
}
