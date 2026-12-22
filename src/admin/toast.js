let toastEl = null;
let hideTimer = null;

function ensureToast() {
  if (toastEl) return toastEl;
  toastEl = document.createElement('div');
  toastEl.className = 'admin-toast';
  document.body.appendChild(toastEl);
  return toastEl;
}

export function showToast(message, { error = false } = {}) {
  const el = ensureToast();
  el.textContent = message;
  el.classList.toggle('is-error', error);
  el.classList.add('is-visible');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
}