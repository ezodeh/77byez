import { state, saveFile } from '../state.js';
import { showToast } from '../toast.js';
import { api } from '../api.js';
import { escapeHtml } from '../../ui/format.js';

let selectedId = null;

function workOptions() {
  return state.works.works
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((w) => `<option value="${w.id}" ${w.id === selectedId ? 'selected' : ''}>${w.id} — ${escapeHtml(w.title.en || w.title.ar)}</option>`)
    .join('');
}

function thumbHtml(item, index, work) {
  const isCover = work.cover && work.cover.src === item.src;
  const media = item.type === 'video'
    ? `<video src="${item.src}" muted></video>`
    : `<img src="${item.src}" alt="" />`;
  return `
    <div class="media-thumb ${isCover ? 'is-cover' : ''}">
      ${media}
      <button class="media-remove" data-remove="${index}" title="Remove">&times;</button>
    </div>
  `;
}

async function persist(container) {
  try {
    await saveFile('works');
    showToast('Saved');
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
  renderMediaFor(container, selectedId);
}

async function handleFiles(container, work, files) {
  for (const file of files) {
    try {
      const result = await api.upload(work.id, file);
      const type = file.type.startsWith('video/') ? 'video' : 'image';
      work.media = work.media || [];
      work.media.push({ type, src: result.path });
      if (!work.cover || !work.cover.src) work.cover = { src: result.path, aspect: '' };
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, { error: true });
    }
  }
  await persist(container);
}

function renderMediaFor(container, workId) {
  selectedId = workId;
  const work = state.works.works.find((w) => w.id === workId);
  const panel = container.querySelector('#media-panel');
  if (!work) { panel.innerHTML = ''; return; }

  panel.innerHTML = `
    <div class="admin-card">
      <h3>Cover</h3>
      <div class="admin-field-row">
        <div class="admin-field"><label>Cover image/video URL (auto-set on first upload)</label><input class="admin-input" id="cover-src" value="${escapeHtml(work.cover?.src || '')}" /></div>
        <div class="admin-field"><label>Aspect ratio (e.g. 4:3, 16:9)</label><input class="admin-input" id="cover-aspect" value="${escapeHtml(work.cover?.aspect || '')}" /></div>
      </div>
      <button class="admin-btn admin-btn-sm" id="save-cover-btn">Save cover</button>
    </div>
    <div class="admin-card">
      <h3>Upload media</h3>
      <div class="dropzone" id="dropzone">Drag files here, or click to browse (images &amp; video)</div>
      <input type="file" id="file-input" multiple accept="image/*,video/*" style="display:none" />
      <div class="admin-field" style="margin-top:14px;">
        <label>Or paste a video URL (YouTube, Vimeo, direct file…)</label>
        <div style="display:flex;gap:8px;">
          <input class="admin-input" id="video-url" placeholder="https://…" />
          <button class="admin-btn admin-btn-sm" id="add-video-btn">Add</button>
        </div>
      </div>
      <div class="media-grid" id="media-grid">
        ${(work.media || []).map((m, i) => thumbHtml(m, i, work)).join('') || '<p style="color:var(--ink-faint);">No media yet.</p>'}
      </div>
    </div>
  `;

  const dropzone = panel.querySelector('#dropzone');
  const fileInput = panel.querySelector('#file-input');
  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => handleFiles(container, work, [...fileInput.files]));
  ['dragenter', 'dragover'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add('is-drag'); }));
  ['dragleave', 'drop'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove('is-drag'); }));
  dropzone.addEventListener('drop', (e) => handleFiles(container, work, [...e.dataTransfer.files]));

  panel.querySelector('#save-cover-btn').addEventListener('click', async () => {
    work.cover = { src: panel.querySelector('#cover-src').value.trim(), aspect: panel.querySelector('#cover-aspect').value.trim() };
    await persist(container);
  });

  panel.querySelector('#add-video-btn').addEventListener('click', async () => {
    const url = panel.querySelector('#video-url').value.trim();
    if (!url) return;
    work.media = work.media || [];
    work.media.push({ type: 'video', src: url });
    await persist(container);
  });

  panel.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.remove);
      const [removed] = work.media.splice(idx, 1);
      if (work.cover && work.cover.src === removed.src) work.cover = { src: '', aspect: '' };
      await persist(container);
    });
  });
}

export function renderMediaScreen(container) {
  if (!selectedId && state.works.works.length) selectedId = state.works.works[0].id;

  container.innerHTML = `
    <div class="admin-header"><h1>Media</h1></div>
    <div class="admin-card">
      <div class="admin-field"><label>Choose a work</label><select class="admin-select" id="work-picker">${workOptions()}</select></div>
    </div>
    <div id="media-panel"></div>
  `;

  container.querySelector('#work-picker').addEventListener('change', (e) => renderMediaFor(container, e.target.value));
  renderMediaFor(container, selectedId);
}