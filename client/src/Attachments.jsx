import React from 'react';
import { Link } from 'react-router';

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

export function AttachmentDetail({ entry }) {
  return <section className="panel attachments">
    <dl className="attachment-details">
      <dt>ファイル名</dt><dd>{entry.image_filename || '（名前未登録）'}</dd>
      <dt>メモ</dt><dd>{entry.title}</dd>
      <dt>ユーザー名</dt><dd>{entry.username}</dd>
      <dt>保存状況</dt><dd className={entry.exists ? undefined : 'danger'}>{entry.exists ? 'あり' : 'ファイルなし'}</dd>
    </dl>
  </section>;
}
