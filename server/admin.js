export function userSummary(db) {
  const summary = db.prepare(`
    SELECT users.username, users.role, users.avatar, COUNT(memos.id) AS memo_count
    FROM users LEFT JOIN memos ON memos.user_id = users.id
    GROUP BY users.id ORDER BY users.username
  `);
  return (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: '管理者権限が必要です。' });
    res.json(summary.all());
  };
}
