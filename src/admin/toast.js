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
  el.classList.remove('is-progress');
  el.textContent = message;
  el.classList.toggle('is-error', error);
  el.classList.add('is-visible');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
}

// A persistent toast with a fill bar, for uploads — doesn't auto-hide. Call `update()`
// as progress arrives; call `done()` (or just show a normal toast) once finished.
export function showProgressToast(message) {
  const el = ensureToast();
  clearTimeout(hideTimer);
  el.classList.remove('is-error');
  el.classList.add('is-visible', 'is-progress');
  el.innerHTML = '<span class="admin-toast-label"></span><span class="admin-toast-bar"><span class="admin-toast-bar-fill"></span></span>';
  const label = el.querySelector('.admin-toast-label');
  const fill = el.querySelector('.admin-toast-bar-fill');
  label.textContent = message;
  return {
    update(fraction, text) {
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
      if (text) label.textContent = text;
    },
    done() {
      el.classList.remove('is-progress', 'is-visible');
    },
  };
}
