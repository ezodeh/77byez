import { state, saveFile } from '../state.js';
import { showToast, showProgressToast } from '../toast.js';
import { api } from '../api.js';
import { escapeHtml } from '../../ui/format.js';

async function save(container) {
  try {
    await saveFile('site');
    showToast('Saved');
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
  renderAppearanceScreen(container);
}

export function renderAppearanceScreen(container) {
  const site = state.site;
  const logo = site.logoAsset || { type: 'placeholder', url: '' };

  container.innerHTML = `
    <div class="admin-header"><h1>Appearance</h1></div>

    <div class="admin-card">
      <h3>Theme</h3>
      <div class="admin-field-row">
        <div class="admin-field">
          <label>Seasonal theme (hidden from visitors until picked here)</label>
          <select class="admin-select" id="theme-select">
            ${['default', 'christmas', 'easter', 'ramadan'].map((t) => `<option value="${t}" ${site.theme === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="admin-field">
          <label>Performance tier override</label>
          <select class="admin-select" id="tier-select">
            ${['auto', 'HIGH', 'MID', 'LOW'].map((t) => `<option value="${t}" ${site.performanceTier === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
      </div>
      <button class="admin-btn admin-btn-primary" id="save-theme-btn">Save</button>
    </div>

    <div class="admin-card">
      <h3>Logo centerpiece</h3>
      <div class="admin-field">
        <label>Asset type</label>
        <select class="admin-select" id="logo-type">
          <option value="placeholder" ${logo.type === 'placeholder' ? 'selected' : ''}>Placeholder "77" (default)</option>
          <option value="svg" ${logo.type === 'svg' ? 'selected' : ''}>SVG</option>
          <option value="obj" ${logo.type === 'obj' ? 'selected' : ''}>OBJ model</option>
        </select>
      </div>
      <div class="admin-field">
        <label>Asset URL (SVG can be uploaded below; OBJ: upload via FTP to /media/logo/ then paste its path here)</label>
        <input class="admin-input" id="logo-url" value="${escapeHtml(logo.url || '')}" placeholder="/media/logo/logo.svg" />
      </div>
      <div class="dropzone" id="logo-dropzone">Drag an SVG here, or click to browse</div>
      <input type="file" id="logo-file-input" accept="image/svg+xml" style="display:none" />
      <div style="margin-top:14px;"><button class="admin-btn admin-btn-primary" id="save-logo-btn">Save</button></div>
    </div>

    <div class="admin-card">
      <h3>Hero hints</h3>
      <div class="admin-field-row">
        <div class="admin-field"><label>Scroll hint (Arabic)</label><input class="admin-input" id="hint-ar" value="${escapeHtml(site.hero.hint.ar)}" /></div>
        <div class="admin-field"><label>Scroll hint (English)</label><input class="admin-input" id="hint-en" value="${escapeHtml(site.hero.hint.en)}" /></div>
      </div>
      <div class="admin-field-row">
        <div class="admin-field"><label>Enter-gallery button (Arabic)</label><input class="admin-input" id="enter-ar" value="${escapeHtml(site.hero.enterCta.ar)}" /></div>
        <div class="admin-field"><label>Enter-gallery button (English)</label><input class="admin-input" id="enter-en" value="${escapeHtml(site.hero.enterCta.en)}" /></div>
      </div>
      <button class="admin-btn admin-btn-primary" id="save-hero-btn">Save</button>
    </div>
  `;

  container.querySelector('#save-theme-btn').addEventListener('click', async () => {
    site.theme = container.querySelector('#theme-select').value;
    site.performanceTier = container.querySelector('#tier-select').value;
    await save(container);
  });

  container.querySelector('#save-logo-btn').addEventListener('click', async () => {
    site.logoAsset = { type: container.querySelector('#logo-type').value, url: container.querySelector('#logo-url').value.trim() };
    await save(container);
  });

  const dropzone = container.querySelector('#logo-dropzone');
  const fileInput = container.querySelector('#logo-file-input');
  dropzone.addEventListener('click', () => fileInput.click());
  const doUpload = async (file) => {
    if (!file) return;
    const progress = showProgressToast(`Uploading ${file.name}…`);
    try {
      const result = await api.upload('_logo', file, (frac) => progress.update(frac, `Uploading ${file.name}… ${Math.round(frac * 100)}%`));
      progress.done();
      container.querySelector('#logo-url').value = result.path;
      container.querySelector('#logo-type').value = 'svg';
      showToast('Logo uploaded — click Save to apply');
    } catch (err) {
      progress.done();
      showToast(`Upload failed: ${err.message}`, { error: true });
    }
  };
  fileInput.addEventListener('change', () => doUpload(fileInput.files[0]));
  ['dragenter', 'dragover'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add('is-drag'); }));
  ['dragleave', 'drop'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove('is-drag'); }));
  dropzone.addEventListener('drop', (e) => doUpload(e.dataTransfer.files[0]));

  container.querySelector('#save-hero-btn').addEventListener('click', async () => {
    site.hero.hint = { ar: container.querySelector('#hint-ar').value, en: container.querySelector('#hint-en').value };
    site.hero.enterCta = { ar: container.querySelector('#enter-ar').value, en: container.querySelector('#enter-en').value };
    await save(container);
  });
}
