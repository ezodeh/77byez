export function openModal(contentHtml, { onMount } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'admin-modal-backdrop';
  backdrop.innerHTML = `<div class="admin-modal">${contentHtml}</div>`;
  document.body.appendChild(backdrop);
  const close = () => backdrop.remove();
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', function onEsc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); }
  });
  if (onMount) onMount(backdrop.querySelector('.admin-modal'), close);
  return { backdrop, close };
}

export function confirmDialog(message) {
  return window.confirm(message); // eslint-disable-line no-alert
}