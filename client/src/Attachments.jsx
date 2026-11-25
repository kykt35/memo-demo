import React from 'react';
import { Link } from 'react-router';
import { StoredImage } from './images.jsx';

export function AttachmentList({ entries }) {
  return <section className="panel attachments">
    {entries.length === 0 ? <p>添付画像はありません。</p> :
      <table><thead><tr><th>ファイル名</th><th>メモ</th><th>ユーザー名</th></tr></thead>
        <tbody>{entries.map(entry => <tr key={entry.key}>
          <td><Link to={'/admin/attachments/' + encodeURIComponent(entry.key)}>
            {entry.image_filename || '（名前未登録）'}
          </Link></td>
          <td>{entry.title}</td><td>{entry.username}</td>
        </tr>)}</tbody>
      </table>}
  </section>;
}

export function AttachmentDetail({ entry, token }) {
  return <section className="panel attachments">
    <dl className="attachment-details">
      <dt>ファイル名</dt><dd>{entry.image_filename || '（名前未登録）'}</dd>
      <dt>メモ</dt><dd>{entry.title}</dd>
      <dt>ユーザー名</dt><dd>{entry.username}</dd>
      <dt>保存状況</dt><dd className={entry.exists ? undefined : 'danger'}>{entry.exists ? 'あり' : 'ファイルなし'}</dd>
    </dl>
    {entry.exists && entry.image?.startsWith('/api/memos/images/') &&
      <StoredImage key={entry.image} src={entry.image} token={token} className="memo-image"
        alt={entry.title + ' の添付画像'} loading={<p role="status">画像を読み込み中…</p>}
        fallback={<p>画像を表示できませんでした。</p>} />}
  </section>;
}
