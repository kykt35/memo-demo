import React, { useEffect, useRef, useState } from 'react';

export default function AdminAttachments({ entries, request }) {
  const active = useRef(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => () => active.current?.abort(), []);

  async function download(entry) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(entry.key);
    setError('');
    try {
      const blob = await request('admin/attachments/' + encodeURIComponent(entry.key), {
        responseType: 'blob', signal: controller.signal
      });
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = entry.downloadName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  return <section className="panel">
    <h2>メモの添付画像</h2>
    {error && <p role="alert">{error}</p>}
    {entries.length === 0 ? <p>添付画像はまだありません。</p> :
      <table className="attachments"><thead><tr><th>ユーザー名</th><th>ファイル名</th><th>操作</th></tr></thead>
        <tbody>{entries.map(entry => <tr key={entry.key}>
          <td>{entry.username}</td><td><bdi>{entry.originalName || entry.downloadName}</bdi></td>
          <td><button disabled={busy !== null} onClick={() => download(entry)}>
            {busy === entry.key ? '変換中…' : 'JPG をダウンロード'}
          </button></td>
        </tr>)}</tbody>
      </table>}
  </section>;
}
