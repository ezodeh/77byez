import { state, saveFile } from '../state.js';
import { showToast, showProgressToast } from '../toast.js';
import { api } from '../api.js';
import { escapeHtml } from '../../ui/format.js';
import { openPanelBuilder } from '../panelBuilder.js';
import { openLecternTextDesigner } from '../lecternTextDesigner.js';
import { confirmDialog } from '../modal.js';
import { importFilesIntoWork, INFO_FILENAME } from '../bulkImport.js';

let selectedId = null;
let scrollToPanelBuilder = false;

// Lets other screens (e.g. the Works table's "Panel" button) jump straight to a given
// work's panel/lectern controls instead of making the admin re-find it from a dropdown.
export function openMediaForWork(id) {
  selectedId = id;
  scrollToPanelBuilder = true;
  location.hash = 'media';
}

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
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const prefix = files.length > 1 ? `File ${i + 1}/${files.length}: ` : '';
    const progress = showProgressToast(`${prefix}Uploading ${file.name}…`);
    try {
      const result = await api.upload(work.id, file, (frac) => progress.update(frac, `${prefix}Uploading ${file.name}… ${Math.round(frac * 100)}%`));
      progress.done();
      const type = file.type.startsWith('video/') ? 'video' : 'image';
      work.media = work.media || [];
      work.media.push({ type, src: result.path });
      if (!work.cover || !work.cover.src) work.cover = { src: result.path, aspect: '' };
    } catch (err) {
      progress.done();
      showToast(`Upload failed: ${err.message}`, { error: true });
    }
  }
  await persist(container);
}

// Lets the admin prepare a whole work's material locally — photos/videos plus one
// combined info.txt "form" (see src/admin/bulkImport.js for its exact fields) — and
// bring all of it in with one folder/multi-file selection instead of uploading and
// re-typing everything one step at a time. Every photo/video/embed lands on the panel
// builder's canvas at its own proportions; the admin still opens the panel builder
// afterward just to arrange them, not to add each one individually.
async function handleBulkImport(container, work, files) {
  const hasMedia = files.some((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
  const hasInfo = files.some((f) => f.name.toLowerCase() === INFO_FILENAME);
  if (!hasMedia && !hasInfo) {
    showToast(`No images, videos or ${INFO_FILENAME} found in that selection`, { error: true });
    return;
  }
  // Importing again adds on top of whatever's already there rather than replacing it —
  // ask first so re-running an import by accident doesn't silently pile up duplicates.
  if (work.panelLayout?.length) {
    const proceed = confirmDialog(`${work.id} already has ${work.panelLayout.length} panel item(s). Importing will add to them, not replace them. Continue?`);
    if (!proceed) return;
  }

  const progress = showProgressToast(`Importing for ${work.id}…`);
  const result = await importFilesIntoWork(work, files, (text, frac) => progress.update(frac, `${work.id}: ${text}`));
  progress.done();

  try {
    await saveFile('works');
    const parts = [];
    if (result.uploaded) parts.push(`${result.uploaded} photo/video`);
    if (result.embeds) parts.push(`${result.embeds} embed`);
    if (result.setDescription) parts.push('description');
    if (result.setLink) parts.push('link');
    showToast(parts.length ? `Imported: ${parts.join(', ')} — open the panel builder to arrange` : 'Nothing new to import');
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
  if (result.errors.length) showToast(`Some files failed: ${result.errors.join('; ')}`, { error: true });
  renderMediaFor(container, work.id);
}

function bulkImportCardHtml() {
  return `
    <div class="admin-card admin-card--highlight">
      <h3>Bulk import</h3>
      <p style="color:var(--ink-faint);font-size:.82rem;margin-top:-6px;">
        Prepare a folder for this work on your computer — all its photos/videos, plus optionally one
        <code>${INFO_FILENAME}</code> file — then bring the whole thing in at once instead of uploading
        one file at a time. Every photo/video/embed lands on the panel builder's canvas at its own
        proportions; you just open the panel builder afterward to arrange them.
      </p>
      <pre style="background:rgba(255,255,255,0.03);border:1px solid var(--line);border-radius:var(--radius-s);padding:10px 12px;font-size:.76rem;color:var(--ink-dim);white-space:pre-wrap;margin:0 0 12px;">description ar: نص الوصف بالعربي هون
description en: The English description here
link: https://example.com/case-study
https://youtube.com/watch?v=xxxx
https://instagram.com/p/xxxx</pre>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="admin-btn admin-btn-sm" id="bulk-folder-btn">Import a folder</button>
        <button class="admin-btn admin-btn-sm" id="bulk-files-btn">Import files</button>
      </div>
      <input type="file" id="bulk-folder-input" webkitdirectory multiple style="display:none" />
      <input type="file" id="bulk-files-input" multiple accept="image/*,video/*,.txt" style="display:none" />
    </div>
  `;
}

// Description/link live here too (not just on the Works screen) so a bulk import's
// result is immediately visible and editable on the same screen it was imported from —
// no need to go hunting for which other screen holds these fields.
function detailsCardHtml(work) {
  const description = work.description || { ar: '', en: '' };
  return `
    <div class="admin-card" id="details-anchor">
      <h3>Description &amp; link</h3>
      <div class="admin-field-row">
        <div class="admin-field"><label>Description (Arabic)</label><textarea class="admin-textarea" id="details-desc-ar" rows="3">${escapeHtml(description.ar || '')}</textarea></div>
        <div class="admin-field"><label>Description (English)</label><textarea class="admin-textarea" id="details-desc-en" rows="3">${escapeHtml(description.en || '')}</textarea></div>
      </div>
      <div class="admin-field"><label>External link</label><input class="admin-input" id="details-link" value="${escapeHtml(work.link || '')}" /></div>
      <button class="admin-btn admin-btn-sm" id="save-details-btn">Save</button>
    </div>
  `;
}

function lecternCardHtml(work) {
  const hasImage = !!work.lecternImage;
  const text = work.lecternText || { ar: '', en: '' };
  const layoutCount = work.panelLayout?.length || 0;
  return `
    <div class="admin-card admin-card--highlight" id="panel-lectern-anchor">
      <h3>Panel builder (3D gallery)</h3>
      <p style="color:var(--ink-faint);font-size:.82rem;margin-top:-6px;">
        Add photos and videos to the panel's glass and arrange them freely — drag, resize, rotate. Videos play
        automatically as visitors walk close, and pause when they walk away. This replaces the plain Cover +
        title look below once you add anything here.
      </p>
      <p style="font-size:.85rem;">${layoutCount ? `${layoutCount} item(s) placed` : 'No custom layout yet — panel shows Cover + title'}</p>
      <button class="admin-btn admin-btn-primary admin-btn-sm" id="open-panel-builder-btn">Open panel builder</button>
    </div>
    <div class="admin-card admin-card--highlight">
      <h3>Lectern (3D gallery)</h3>
      <p style="color:var(--ink-faint);font-size:.82rem;margin-top:-6px;">
        The lectern beside the panel defaults to a plain book/blank-page — set a photo or a caption below to
        replace that.
      </p>
      <div class="admin-field-row">
        <div class="admin-field">
          <label>Lectern image</label>
          ${hasImage ? `<div class="media-thumb" style="width:120px;"><img src="${escapeHtml(work.lecternImage)}" alt="" /></div>` : ''}
          <div style="display:flex;gap:8px;margin-top:8px;">
            <button class="admin-btn admin-btn-sm" id="lectern-image-btn">${hasImage ? 'Replace' : 'Upload'}</button>
            ${hasImage ? '<button class="admin-btn admin-btn-sm admin-btn-danger" id="lectern-image-clear">Remove</button>' : ''}
          </div>
          <input type="file" id="lectern-image-input" accept="image/*" style="display:none" />
        </div>
      </div>
      <div class="admin-field">
        <label>Lectern caption</label>
        <p style="font-size:.85rem;">${(text.ar || text.en) ? escapeHtml(text.ar || text.en) : 'No caption yet — plain book/blank-page shows instead'}</p>
        <button class="admin-btn admin-btn-sm" id="design-lectern-text-btn">Design caption</button>
      </div>
      <p style="color:var(--ink-faint);font-size:.78rem;">If both an image and a caption are set, the image wins on the lectern.</p>
    </div>
  `;
}

function renderMediaFor(container, workId) {
  selectedId = workId;
  const work = state.works.works.find((w) => w.id === workId);
  const panel = container.querySelector('#media-panel');
  if (!work) { panel.innerHTML = ''; return; }

  panel.innerHTML = `
    ${bulkImportCardHtml()}
    ${detailsCardHtml(work)}
    ${lecternCardHtml(work)}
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

  if (scrollToPanelBuilder) {
    scrollToPanelBuilder = false;
    panel.querySelector('#panel-lectern-anchor')?.scrollIntoView({ block: 'start' });
  }

  const dropzone = panel.querySelector('#dropzone');
  const fileInput = panel.querySelector('#file-input');
  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => handleFiles(container, work, [...fileInput.files]));
  ['dragenter', 'dragover'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add('is-drag'); }));
  ['dragleave', 'drop'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove('is-drag'); }));
  dropzone.addEventListener('drop', (e) => handleFiles(container, work, [...e.dataTransfer.files]));

  const bulkFolderInput = panel.querySelector('#bulk-folder-input');
  const bulkFilesInput = panel.querySelector('#bulk-files-input');
  panel.querySelector('#bulk-folder-btn').addEventListener('click', () => bulkFolderInput.click());
  panel.querySelector('#bulk-files-btn').addEventListener('click', () => bulkFilesInput.click());
  bulkFolderInput.addEventListener('change', () => {
    const files = [...bulkFolderInput.files];
    bulkFolderInput.value = '';
    if (files.length) handleBulkImport(container, work, files);
  });
  bulkFilesInput.addEventListener('change', () => {
    const files = [...bulkFilesInput.files];
    bulkFilesInput.value = '';
    if (files.length) handleBulkImport(container, work, files);
  });

  panel.querySelector('#save-cover-btn').addEventListener('click', async () => {
    work.cover = { src: panel.querySelector('#cover-src').value.trim(), aspect: panel.querySelector('#cover-aspect').value.trim() };
    await persist(container);
  });

  panel.querySelector('#save-details-btn').addEventListener('click', async () => {
    work.description = {
      ar: panel.querySelector('#details-desc-ar').value.trim(),
      en: panel.querySelector('#details-desc-en').value.trim(),
    };
    work.link = panel.querySelector('#details-link').value.trim();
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

  panel.querySelector('#open-panel-builder-btn').addEventListener('click', () => {
    openPanelBuilder(work, () => renderMediaFor(container, work.id));
  });

  const lecternImageInput = panel.querySelector('#lectern-image-input');
  panel.querySelector('#lectern-image-btn').addEventListener('click', () => lecternImageInput.click());
  lecternImageInput.addEventListener('change', async () => {
    const file = lecternImageInput.files[0];
    if (!file) return;
    const progress = showProgressToast(`Uploading ${file.name}…`);
    try {
      const result = await api.upload(work.id, file, (frac) => progress.update(frac, `Uploading ${file.name}… ${Math.round(frac * 100)}%`));
      progress.done();
      work.lecternImage = result.path;
      await persist(container);
    } catch (err) {
      progress.done();
      showToast(`Upload failed: ${err.message}`, { error: true });
    }
  });
  panel.querySelector('#lectern-image-clear')?.addEventListener('click', async () => {
    work.lecternImage = '';
    await persist(container);
  });

  panel.querySelector('#design-lectern-text-btn').addEventListener('click', () => {
    openLecternTextDesigner(work, () => renderMediaFor(container, work.id));
  });
}

// Groups a folder selection's files by their immediate subfolder name (the segment
// right after the selected root folder itself in webkitRelativePath) — e.g. selecting
// "AllWorks" containing "AllWorks/w01/photo.jpg" groups that file under "w01". Each
// group whose name matches an existing work's ID is imported for that work in one pass.
async function handleAllWorksImport(container, files) {
  const byWorkId = new Map();
  files.forEach((file) => {
    const parts = (file.webkitRelativePath || '').split('/');
    if (parts.length < 3) return; // need <root>/<workId>/<file> at minimum
    const workId = parts[1];
    if (!byWorkId.has(workId)) byWorkId.set(workId, []);
    byWorkId.get(workId).push(file);
  });

  const matched = [];
  const skipped = [];
  byWorkId.forEach((groupFiles, workId) => {
    const work = state.works.works.find((w) => w.id === workId);
    if (work) matched.push({ work, files: groupFiles });
    else skipped.push(workId);
  });

  if (!matched.length) {
    showToast(`No subfolder matched a work ID. Found: ${[...byWorkId.keys()].join(', ') || 'none'}`, { error: true });
    return;
  }

  const alreadyHasItems = matched.filter((m) => m.work.panelLayout?.length).map((m) => m.work.id);
  if (alreadyHasItems.length) {
    const proceed = confirmDialog(`These works already have panel items and importing will add to them, not replace them: ${alreadyHasItems.join(', ')}. Continue with all ${matched.length} work(s)?`);
    if (!proceed) return;
  }

  const progress = showProgressToast(`Importing ${matched.length} work(s)…`);
  const results = [];
  for (let i = 0; i < matched.length; i++) {
    const { work, files: groupFiles } = matched[i];
    const result = await importFilesIntoWork(work, groupFiles, (text, frac) => {
      progress.update((i + frac) / matched.length, `${work.id} (${i + 1}/${matched.length}): ${text}`);
    });
    results.push({ workId: work.id, ...result });
  }
  progress.done();

  try {
    await saveFile('works');
    const failed = results.filter((r) => r.errors.length);
    let msg = `Imported ${matched.length} work(s)`;
    if (skipped.length) msg += ` — skipped folder(s) not matching a work ID: ${skipped.join(', ')}`;
    showToast(msg);
    if (failed.length) showToast(`Some files failed in: ${failed.map((r) => r.workId).join(', ')}`, { error: true });
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
  renderMediaFor(container, selectedId);
}

function allWorksImportCardHtml() {
  return `
    <div class="admin-card admin-card--highlight">
      <h3>Bulk import — all works</h3>
      <p style="color:var(--ink-faint);font-size:.82rem;margin-top:-6px;">
        Select ONE folder that contains a subfolder per work, each subfolder named exactly by that
        work's ID (e.g. <code>w01</code>, <code>w02</code>…). Everything inside a subfolder — photos,
        videos, and its own <code>${INFO_FILENAME}</code> — is imported for that work, same as the
        single-work import below.
      </p>
      <button class="admin-btn admin-btn-sm" id="all-works-import-btn">Import a folder of works</button>
      <input type="file" id="all-works-import-input" webkitdirectory multiple style="display:none" />
    </div>
  `;
}

export function renderMediaScreen(container) {
  if (!selectedId && state.works.works.length) selectedId = state.works.works[0].id;

  container.innerHTML = `
    <div class="admin-header"><h1>Media &amp; Panels</h1></div>
    ${allWorksImportCardHtml()}
    <div class="admin-card">
      <div class="admin-field"><label>Choose a work</label><select class="admin-select" id="work-picker">${workOptions()}</select></div>
    </div>
    <div id="media-panel"></div>
  `;

  const allWorksInput = container.querySelector('#all-works-import-input');
  container.querySelector('#all-works-import-btn').addEventListener('click', () => allWorksInput.click());
  allWorksInput.addEventListener('change', () => {
    const files = [...allWorksInput.files];
    allWorksInput.value = '';
    if (files.length) handleAllWorksImport(container, files);
  });

  container.querySelector('#work-picker').addEventListener('change', (e) => renderMediaFor(container, e.target.value));
  renderMediaFor(container, selectedId);
}
