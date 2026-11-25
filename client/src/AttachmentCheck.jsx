import React, { useEffect, useRef, useState } from 'react';

export default function AttachmentCheck({ request }) {
  const pending = useRef(null);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => pending.current?.abort(), []);

  async function check() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    setRows(null);
    try {
      const results = await request('admin/attachment-status', { signal: controller.signal });
      if (!controller.signal.aborted) setRows(results);
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <section className="panel attachment-check">
    <h2>添付画像の存在確認</h2>
    <button onClick={check} disabled={busy}>{busy ? '確認中…' : '添付画像を確認'}</button>
    {error && <p role="alert">{error}</p>}
    {rows && <p role="status">{rows.length
      ? `添付画像 ${rows.length} 件のうち、ファイルなし ${rows.filter(row => !row.exists).length} 件`
      : '添付画像はありません。'}</p>}
    {rows?.length > 0 && <table><thead><tr>
      <th>ユーザー名</th><th>メモ</th><th>ファイル名</th><th>保存状況</th>
    </tr></thead><tbody>{rows.map(row => <tr key={row.id}>
      <td>{row.username}</td><td>{row.title}</td><td>{row.image_filename || '（名前未登録）'}</td>
      <td className={row.exists ? undefined : 'danger'}>{row.exists ? 'あり' : 'ファイルなし'}</td>
    </tr>)}</tbody></table>}
  </section>;
}
