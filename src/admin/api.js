async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let body = null;
  let parseFailed = false;
  try { body = await res.json(); } catch { parseFailed = true; }
  // A non-JSON (or empty) response — e.g. a dev server with no PHP behind /api, or a
  // proxy/host returning an HTML error page — is not a valid API reply even if the HTTP
  // status itself was 200. Surface it as a clear "server unreachable" error instead of
  // silently returning null and letting the caller crash on the next destructure.
  if (parseFailed || body === null) {
    const err = new Error('api_unreachable');
    err.status = res.status;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(body.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export const api = {
  checkAuth: () => request('/api/auth.php'),
  login: (username, password) => request('/api/auth.php', { method: 'POST', body: JSON.stringify({ action: 'login', username, password }) }),
  logout: () => request('/api/auth.php', { method: 'POST', body: JSON.stringify({ action: 'logout' }) }),
  save: (file, data) => request('/api/save.php', { method: 'POST', body: JSON.stringify({ file, data }) }),
  upload: async (workId, file) => {
    const fd = new FormData();
    fd.append('workId', workId);
    fd.append('file', file);
    const res = await fetch('/api/upload.php', { method: 'POST', body: fd });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body;
  },
  listSnapshots: () => request('/api/backup.php'),
  restoreSnapshot: (file, snapshot) => request('/api/backup.php', { method: 'POST', body: JSON.stringify({ action: 'restore', file, snapshot }) }),
};