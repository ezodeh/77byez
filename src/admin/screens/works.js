import { state, saveFile, emptyWork } from '../state.js';
import { openModal, confirmDialog } from '../modal.js';
import { showToast } from '../toast.js';
import { escapeHtml } from '../../ui/format.js';
import { openMediaForWork } from './media.js';

let searchTerm = '';

function groupOptions(selected) {
  const groups = Object.entries(state.works.groups || {});
  return `<option value="">— none (standalone panel) —</option>` +
    groups.map(([id, g]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${escapeHtml(g.title.en || g.title.ar)}</option>`).join('');
}

function domainOptions(selected) {
  return Object.entries(state.works.domains).map(([id, d]) =>
    `<option value="${id}" ${id === selected ? 'selected' : ''}>${escapeHtml(d.en || d.ar)}</option>`).join('');
}

function formHtml(work) {
  return `
    <h2>${work._isNew ? 'Add work' : `Edit ${escapeHtml(work.id)}`}</h2>
    <div class="admin-field-row">
      <div class="admin-field"><label>Title (Arabic)</label><input class="admin-input" data-f="title.ar" value="${escapeHtml(work.title.ar)}" /></div>
      <div class="admin-field"><label>Title (English)</label><input class="admin-input" data-f="title.en" value="${escapeHtml(work.title.en)}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Domain</label><select class="admin-select" data-f="domain">${domainOptions(work.domain)}</select></div>
      <div class="admin-field"><label>Year</label><input class="admin-input" type="number" data-f="year" value="${work.year || ''}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Role (Arabic)</label><input class="admin-input" data-f="role.ar" value="${escapeHtml(work.role.ar)}" /></div>
      <div class="admin-field"><label>Role (English)</label><input class="admin-input" data-f="role.en" value="${escapeHtml(work.role.en)}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Description (Arabic)</label><textarea class="admin-textarea" rows="3" data-f="description.ar">${escapeHtml(work.description.ar)}</textarea></div>
      <div class="admin-field"><label>Description (English)</label><textarea class="admin-textarea" rows="3" data-f="description.en">${escapeHtml(work.description.en)}</textarea></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Collaborators</label><input class="admin-input" data-f="collaborators" value="${escapeHtml(work.collaborators)}" /></div>
      <div class="admin-field"><label>Tools (comma-separated)</label><input class="admin-input" data-f="tools" value="${escapeHtml((work.tools || []).join(', '))}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>External link</label><input class="admin-input" data-f="link" value="${escapeHtml(work.link)}" /></div>
      <div class="admin-field"><label>Order within domain</label><input class="admin-input" type="number" data-f="order" value="${work.order || 0}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Group (for wide/multi-piece panels)</label><select class="admin-select" data-f="group">${groupOptions(work.group)}</select></div>
      <div class="admin-field"><label>Adjacency key (place next to another panel)</label><input class="admin-input" data-f="adjacency" value="${escapeHtml(work.adjacency || '')}" /></div>
    </div>
    <div class="admin-field-row">
      <div class="admin-field"><label>Lectern action</label>
        <select class="admin-select" data-f="lectern">
          <option value="popup" ${work.lectern === 'popup' ? 'selected' : ''}>Detail popup</option>
          <option value="fliphtml" ${work.lectern === 'fliphtml' ? 'selected' : ''}>FlipHTML embed</option>
        </select>
      </div>
      <div class="admin-field"><label>FlipHTML URL (if applicable)</label><input class="admin-input" data-f="fliphtml_url" value="${escapeHtml(work.fliphtml_url || '')}" /></div>
    </div>
    <label class="admin-checkbox"><input type="checkbox" data-f="featured" ${work.featured ? 'checked' : ''} /> Featured on homepage</label>
    <div class="admin-modal-actions">
      <button class="admin-btn" data-cancel>Cancel</button>
      <button class="admin-btn admin-btn-primary" data-save>Save</button>
    </div>
  `;
}

function readForm(modalEl, work) {
  modalEl.querySelectorAll('[data-f]').forEach((el) => {
    const path = el.dataset.f.split('.');
    let value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.f === 'tools') value = value.split(',').map((s) => s.trim()).filter(Boolean);
    if (el.dataset.f === 'year' || el.dataset.f === 'order') value = Number(value) || 0;
    if (el.dataset.f === 'group') value = value || null;
    if (path.length === 2) work[path[0]][path[1]] = value;
    else work[path[0]] = value;
  });
  return work;
}

function openWorkForm(work, { isNew }) {
  work._isNew = isNew;
  openModal(formHtml(work), {
    onMount(modalEl, close) {
      modalEl.querySelector('[data-cancel]').addEventListener('click', close);
      modalEl.querySelector('[data-save]').addEventListener('click', async () => {
        const updated = readForm(modalEl, work);
        delete updated._isNew;
        if (isNew) state.works.works.push(updated);
        try {
          await saveFile('works');
          showToast('Saved');
          close();
          renderWorksScreen(document.getElementById('admin-content'));
        } catch (err) {
          showToast(`Save failed: ${err.message}`, { error: true });
        }
      });
    },
  });
}

async function deleteWork(id) {
  if (!confirmDialog(`Delete work ${id}? This cannot be undone (a backup snapshot is kept).`)) return;
  state.works.works = state.works.works.filter((w) => w.id !== id);
  try {
    await saveFile('works');
    showToast('Deleted');
    renderWorksScreen(document.getElementById('admin-content'));
  } catch (err) {
    showToast(`Delete failed: ${err.message}`, { error: true });
  }
}

function duplicateWork(id) {
  const original = state.works.works.find((w) => w.id === id);
  if (!original) return;
  const copy = JSON.parse(JSON.stringify(original));
  copy.id = emptyWork().id;
  copy.title = { ar: `${copy.title.ar} (نسخة)`, en: `${copy.title.en} (copy)` };
  copy.featured = false;
  openWorkForm(copy, { isNew: true });
}

function rowHtml(work) {
  const domain = state.works.domains[work.domain];
  return `
    <tr>
      <td>${escapeHtml(work.id)}</td>
      <td>${escapeHtml(work.title.ar)}<br><small style="color:var(--ink-faint)">${escapeHtml(work.title.en)}</small></td>
      <td>${escapeHtml(domain ? domain.en : work.domain)}</td>
      <td>${work.year || ''}</td>
      <td>${work.featured ? '★' : ''}</td>
      <td>
        <button class="admin-btn admin-btn-sm" data-edit="${work.id}">Edit</button>
        <button class="admin-btn admin-btn-sm admin-btn-primary" data-panel="${work.id}" title="Edit what shows on this work's panel &amp; lectern in the 3D gallery">Panel</button>
        <button class="admin-btn admin-btn-sm" data-dup="${work.id}">Duplicate</button>
        <button class="admin-btn admin-btn-sm admin-btn-danger" data-del="${work.id}">Delete</button>
      </td>
    </tr>
  `;
}

export function renderWorksScreen(container) {
  const list = state.works.works
    .filter((w) => !searchTerm || (w.title.ar + w.title.en + w.id).toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => a.id.localeCompare(b.id));

  container.innerHTML = `
    <div class="admin-header"><h1>Works (${state.works.works.length})</h1></div>
    <div class="admin-toolbar">
      <input class="admin-input admin-search" id="work-search" placeholder="Search by title or id…" value="${escapeHtml(searchTerm)}" />
      <button class="admin-btn admin-btn-primary" id="add-work-btn">+ Add work</button>
    </div>
    <div class="admin-card" style="overflow-x:auto;">
      <table class="admin-table">
        <thead><tr><th>ID</th><th>Title</th><th>Domain</th><th>Year</th><th>★</th><th>Actions</th></tr></thead>
        <tbody>${list.map(rowHtml).join('')}</tbody>
      </table>
    </div>
  `;

  container.querySelector('#work-search').addEventListener('input', (e) => {
    searchTerm = e.target.value;
    renderWorksScreen(container);
  });
  container.querySelector('#add-work-btn').addEventListener('click', () => openWorkForm(emptyWork(), { isNew: true }));
  container.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
    const work = state.works.works.find((w) => w.id === btn.dataset.edit);
    openWorkForm(work, { isNew: false });
  }));
  container.querySelectorAll('[data-dup]').forEach((btn) => btn.addEventListener('click', () => duplicateWork(btn.dataset.dup)));
  container.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', () => deleteWork(btn.dataset.del)));
  container.querySelectorAll('[data-panel]').forEach((btn) => btn.addEventListener('click', () => openMediaForWork(btn.dataset.panel)));
}
