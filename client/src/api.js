export async function api(path, { token, method = 'GET', data, signal, responseType = 'json' } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch('/api/' + path, { method, headers, body: JSON.stringify(data), signal });
  if (res.status === 204) return null;
  if (res.ok && responseType === 'blob') return res.blob();
  const result = await res.json();
  if (!res.ok) {
    const error = new Error(result.error || '通信に失敗しました。');
    error.status = res.status;
    throw error;
  }
  return result;
}
