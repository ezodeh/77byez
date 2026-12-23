import { state, saveFile } from '../state.js';
import { openModal, confirmDialog } from '../modal.js';
import { showToast } from '../toast.js';
import { escapeHtml } from '../../ui/format.js';
import { openLayoutEditor } from '../layoutEditor.js';

function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `group-${Date.now()}`;
}

async function persist(container) {
  try {
    await saveFile('works');
    showToast('Saved');
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
  renderPanelsScreen(container);
}

function domainOptions(selected) {
  return Object.entries(state.works.domains).map(([id, d]) =>
    `<option value="${id}" ${id === selected ? 'selected' : ''}>${escapeHtml(d.en || d.ar)}</option>`).join('');
}

function openGroupMembersModal(container, groupId) {
  const works = state.works.works;
  openModal(`
    <h2>Members — ${escapeHtml(state.works.groups[groupId].title.en)}</h2>
    <p style="color:var(--ink-faint);font-size:.85rem;">Check the works that belong to this wide panel.</p>
    <div style="max-height:360px;overflow-y:auto;">
      ${works.map((w) => `
        <label class="admin-checkbox" style="display:flex;padding:6px 0;">
          <input type="checkbox" data-member="${w.id}" ${w.group === groupId ? 'checked' : ''} />
          ${escapeHtml(w.id)} — ${escapeHtml(w.title.en || w.title.ar)}
        </label>
      `).join('')}
    </div>
    <div class="admin-modal-actions">
      <button class="admin-btn" data-cancel>Cancel</button>
      <button class="admin-btn admin-btn-primary" data-save>Save</button>
    </div>
  `, {
    onMount(modalEl, close) {
      modalEl.querySelector('[data-cancel]').addEventListener('click', close);
      modalEl.querySelector('[data-save]').addEventListener('click', async () => {
        modalEl.querySelectorAll('[data-member]').forEach((cb) => {
          const work = works.find((w) => w.id === cb.dataset.member);
          if (cb.checked) work.group = groupId;
          else if (work.group === groupId) work.group = null;
        });
        close();
        await persist(document.getElementById('admin-content'));
      });
    },
  });
}

function openGroupForm(container, group) {
  const isNew = !group;
  const g = group || { title: { ar: '', en: '' }, domain: Object.keys(state.works.domains)[0], order: Object.keys(state.works.groups).length + 1 };
  openModal(`
    <h2>${isNew ? 'New group' : 'Edit group'}</h2>
    <div class="admin-field-row">
      <div class="admin-field"><label>Title (Arabic)</label><input class="admin-input" data-f="title.ar" value="${escapeHtml(g.title.ar)}" /></div>
      <div class="admin-field"><label>Title (English)</label><input class="admin-input" data-f="title.en" value="${escapeHtml(g.title.en)}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Domain</label><select class="admin-select" data-f="domain">${domainOptions(g.domain)}</select></div>
      <div class="admin-field"><label>Order</label><input class="admin-input" type="number" data-f="order" value="${g.order}" /></div>
    </div>
    <div class="admin-modal-actions">
      <button class="admin-btn" data-cancel>Cancel</button>
      <button class="admin-btn admin-btn-primary" data-save>Save</button>
    </div>
  `, {
    onMount(modalEl, close) {
      modalEl.querySelector('[data-cancel]').addEventListener('click', close);
      modalEl.querySelector('[data-save]').addEventListener('click', async () => {
        const titleAr = modalEl.querySelector('[data-f="title.ar"]').value.trim();
        const titleEn = modalEl.querySelector('[data-f="title.en"]').value.trim();
        const domain = modalEl.querySelector('[data-f="domain"]').value;
        const order = Number(modalEl.querySelector('[data-f="order"]').value) || 0;
        const id = isNew ? slugify(titleEn || titleAr) : Object.keys(state.works.groups).find((k) => state.works.groups[k] === group);
        state.works.groups[id] = { title: { ar: titleAr, en: titleEn }, domain, order };
        close();
        await persist(document.getElementById('admin-content'));
      });
    },
  });
}

async function deleteGroup(container, groupId) {
  if (!confirmDialog('Delete this group? Member works become standalone panels again.')) return;
  state.works.works.forEach((w) => { if (w.group === groupId) w.group = null; });
  delete state.works.groups[groupId];
  await persist(container);
}

function adjacencySections() {
  const byKey = new Map();
  state.works.works.forEach((w) => {
    if (!w.adjacency) return;
    if (!byKey.has(w.adjacency)) byKey.set(w.adjacency, []);
    byKey.get(w.adjacency).push(w);
  });
  if (!byKey.size) return '<p style="color:var(--ink-faint);">No adjacency pairs yet. Set the same "adjacency key" on two works in the Works screen to place their panels side by side.</p>';
  return `<ul class="snapshot-list">
    ${[...byKey.entries()].map(([key, list]) => `<li><span>${escapeHtml(key)}</span><span>${list.map((w) => escapeHtml(w.id)).join(' + ')}</span></li>`).join('')}
  </ul>`;
}

export function renderPanelsScreen(container) {
  const groups = Object.entries(state.works.groups || {}).sort((a, b) => a[1].order - b[1].order);

  container.innerHTML = `
    <div class="admin-header"><h1>Panels &amp; Layout</h1></div>
    <div class="admin-card">
      <div class="admin-toolbar"><h3 style="margin:0;">Gallery layout</h3><span class="admin-nav-spacer"></span><button class="admin-btn admin-btn-primary" id="open-layout-editor-btn">Open bird's-eye editor</button></div>
      <p style="color:var(--ink-faint);font-size:.82rem;">
        Panels auto-arrange in rings around the center logo. Open the bird's-eye view to drag
        any panel to a custom spot and rotate it — only the ones you move are pinned there;
        everything else stays on the automatic layout.
      </p>
    </div>
    <div class="admin-card">
      <div class="admin-toolbar"><h3 style="margin:0;">Groups (wide panels)</h3><span class="admin-nav-spacer"></span><button class="admin-btn admin-btn-primary" id="add-group-btn">+ New group</button></div>
      <table class="admin-table">
        <thead><tr><th>Title</th><th>Domain</th><th>Order</th><th>Members</th><th>Actions</th></tr></thead>
        <tbody>
          ${groups.map(([id, g]) => `
            <tr>
              <td>${escapeHtml(g.title.en || g.title.ar)}</td>
              <td>${escapeHtml((state.works.domains[g.domain] || {}).en || g.domain)}</td>
              <td>${g.order}</td>
              <td>${state.works.works.filter((w) => w.group === id).length}</td>
              <td>
                <button class="admin-btn admin-btn-sm" data-members="${id}">Members</button>
                <button class="admin-btn admin-btn-sm" data-edit-group="${id}">Edit</button>
                <button class="admin-btn admin-btn-sm admin-btn-danger" data-del-group="${id}">Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    <div class="admin-card">
      <h3>Adjacency pairs</h3>
      ${adjacencySections()}
    </div>
  `;

  container.querySelector('#open-layout-editor-btn').addEventListener('click', () => openLayoutEditor());
  container.querySelector('#add-group-btn').addEventListener('click', () => openGroupForm(container, null));
  container.querySelectorAll('[data-edit-group]').forEach((btn) => btn.addEventListener('click', () => openGroupForm(container, state.works.groups[btn.dataset.editGroup])));
  container.querySelectorAll('[data-del-group]').forEach((btn) => btn.addEventListener('click', () => deleteGroup(container, btn.dataset.delGroup)));
  container.querySelectorAll('[data-members]').forEach((btn) => btn.addEventListener('click', () => openGroupMembersModal(container, btn.dataset.members)));
}
