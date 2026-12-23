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
  // XMLHttpRequest (not fetch) specifically so upload progress is observable — fetch has
  // no upload-progress event, and video files in particular can take long enough that
  // "nothing happening" reads as stuck rather than uploading.
  upload: (workId, file, onProgress) => new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('workId', workId);
    fd.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload.php');
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    });
    xhr.addEventListener('load', () => {
      let body = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* body stays null, handled below */ }
      if (!body) { reject(Object.assign(new Error('api_unreachable'), { status: xhr.status })); return; }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(Object.assign(new Error(body.error || `HTTP ${xhr.status}`), { status: xhr.status, body }));
    });
    xhr.addEventListener('error', () => reject(new Error('network_error')));
    xhr.send(fd);
  }),
  listSnapshots: () => request('/api/backup.php'),
  restoreSnapshot: (file, snapshot) => request('/api/backup.php', { method: 'POST', body: JSON.stringify({ action: 'restore', file, snapshot }) }),
};
