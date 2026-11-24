const key = 'memo-demo.session';

export function readSession() {
  try {
    const session = JSON.parse(window.sessionStorage.getItem(key));
    if (typeof session?.token === 'string' && session.token &&
        typeof session.user?.username === 'string' && ['user', 'admin'].includes(session.user.role)) {
      return session;
    }
  } catch {
    // Storage may be disabled or contain an unreadable session.
  }
  return null;
}

export function writeSession(session) {
  try {
    if (session) window.sessionStorage.setItem(key, JSON.stringify(session));
    else window.sessionStorage.removeItem(key);
  } catch {
    // Login still works in memory when browser storage is unavailable.
  }
}
