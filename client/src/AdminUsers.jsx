import React, { useState } from 'react';
import AttachmentCheck from './AttachmentCheck.jsx';
import Profile, { Avatar } from './Profile.jsx';

export default function AdminUsers({ users, request, token, onSave }) {
  const [selectedId, select] = useState(null);
  const [notice, setNotice] = useState('');
  const selected = users.find(user => user.id === selectedId);
  if (selected) return <>
    <h2>{selected.username} のプロフィールを編集</h2>
    <Profile key={selected.id} initial={selected} request={request} token={token}
      endpoint={'admin/users/' + selected.id + '/profile'} onCancel={() => select(null)}
      onSave={updated => {
        onSave(selected, updated);
        select(null);
        setNotice(updated.username + ' のプロフィールを保存しました。');
      }} />
  </>;
  return <><section className="panel"><h2>ユーザー一覧</h2>
    {notice && <p role="status">{notice}</p>}
    <table><thead><tr><th>ユーザー名</th><th>権限</th><th>メモ件数</th><th>操作</th></tr></thead>
      <tbody>{users.map(user => <tr key={user.id}>
        <td><span className="person"><Avatar username={user.username} src={user.avatar} token={token} />{user.username}</span></td>
        <td>{user.role === 'admin' ? '管理者' : '一般'}</td><td>{user.memo_count}</td>
        <td><button aria-label={user.username + ' を編集'} onClick={() => { setNotice(''); select(user.id); }}>編集</button></td>
      </tr>)}</tbody>
    </table>
  </section>
    <AttachmentCheck request={request} />
  </>;
}
