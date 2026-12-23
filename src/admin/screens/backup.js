import { loadState } from '../state.js';
import { api } from '../api.js';
import { showToast } from '../toast.js';
import { confirmDialog } from '../modal.js';

function formatTime(unix) {
  return new Date(unix * 1000).toLocaleString();
}

function snapshotListHtml(file, items) {
  if (!items.length) return `<p style="color:var(--ink-faint);font-size:.85rem;">No snapshots yet — one is taken automatically every time you save.</p>`;
  return `<ul class="snapshot-list">
    ${items.map((s) => `
      <li>
        <span>${formatTime(s.time)}</span>
        <span>
          <a class="admin-btn admin-btn-sm" href="/api/backup.php?file=${file}&snapshot=${encodeURIComponent(s.name)}" target="_blank" rel="noopener">Download</a>
          <button class="admin-btn admin-btn-sm admin-btn-danger" data-restore="${file}::${s.name}">Restore</button>
        </span>
      </li>
    `).join('')}
  </ul>`;
}

export async function renderBackupScreen(container) {
  container.innerHTML = `<div class="admin-header"><h1>Backup</h1></div><p style="color:var(--ink-faint);">Loading snapshots…</p>`;

  let snapshots = { works: [], partners: [], site: [] };
  try {
    const res = await api.listSnapshots();
    snapshots = res.snapshots;
  } catch (err) {
    showToast(`Could not load snapshots: ${err.message}`, { error: true });
  }

  container.innerHTML = `
    <div class="admin-header"><h1>Backup</h1></div>
    <div class="admin-card">
      <h3>Download current live data</h3>
      <div class="admin-toolbar">
        <a class="admin-btn" href="/data/works.json" download>works.json</a>
        <a class="admin-btn" href="/data/partners.json" download>partners.json</a>
        <a class="admin-btn" href="/data/site.json" download>site.json</a>
      </div>
    </div>
    <div class="admin-card"><h3>works.json snapshots</h3>${snapshotListHtml('works', snapshots.works || [])}</div>
    <div class="admin-card"><h3>partners.json snapshots</h3>${snapshotListHtml('partners', snapshots.partners || [])}</div>
    <div class="admin-card"><h3>site.json snapshots</h3>${snapshotListHtml('site', snapshots.site || [])}</div>
  `;

  container.querySelectorAll('[data-restore]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [file, snapshot] = btn.dataset.restore.split('::');
      if (!confirmDialog(`Restore ${file}.json from ${snapshot}? The current version will be snapshotted first, so this is reversible.`)) return;
      try {
        await api.restoreSnapshot(file, snapshot);
        await loadState();
        showToast('Restored');
        renderBackupScreen(container);
      } catch (err) {
        showToast(`Restore failed: ${err.message}`, { error: true });
      }
    });
  });
}
