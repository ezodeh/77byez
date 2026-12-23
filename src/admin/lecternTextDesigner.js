import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { saveFile } from './state.js';
import { escapeHtml } from '../ui/format.js';
import { drawLecternText, LECTERN_TEXT_DEFAULTS, TEXT_BOX_ASPECT } from '../data/canvasText.js';

const PREVIEW_W = 380;
const PREVIEW_H = Math.round(PREVIEW_W * TEXT_BOX_ASPECT);

const WEIGHTS = [
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 600, label: 'Semibold' },
  { value: 700, label: 'Bold' },
];
const ALIGNS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

// Lets the admin design the lectern caption's alignment/size/weight with a live preview
// box that renders via the exact same drawLecternText() routine the 3D lectern itself
// uses — a styling choice that "looks right" here is guaranteed to look identical there.
export function openLecternTextDesigner(work, onSaved) {
  const text = work.lecternText || { ar: '', en: '' };
  const style = { ...LECTERN_TEXT_DEFAULTS, ...(work.lecternTextStyle || {}) };
  let previewLang = text.ar ? 'ar' : 'en';

  openModal(`
    <h2>Lectern caption designer — ${work.id}</h2>
    <div class="ltd-layout">
      <div class="ltd-controls">
        <div class="admin-field">
          <label>Caption (Arabic)</label>
          <textarea class="admin-input" id="ltd-text-ar" rows="3" dir="rtl">${escapeHtml(text.ar || '')}</textarea>
        </div>
        <div class="admin-field">
          <label>Caption (English)</label>
          <textarea class="admin-input" id="ltd-text-en" rows="3">${escapeHtml(text.en || '')}</textarea>
        </div>
        <div class="admin-field">
          <label>Alignment</label>
          <div class="ltd-btn-group" id="ltd-align">
            ${ALIGNS.map((a) => `<button type="button" class="admin-btn admin-btn-sm" data-align="${a.value}">${a.label}</button>`).join('')}
          </div>
        </div>
        <div class="admin-field">
          <label>Size</label>
          <input type="range" id="ltd-size" min="0.08" max="0.22" step="0.01" value="${style.fontSize}" />
        </div>
        <div class="admin-field">
          <label>Weight</label>
          <div class="ltd-btn-group" id="ltd-weight">
            ${WEIGHTS.map((w) => `<button type="button" class="admin-btn admin-btn-sm" data-weight="${w.value}">${w.label}</button>`).join('')}
          </div>
        </div>
        <div class="admin-field">
          <label>Preview language</label>
          <div class="ltd-btn-group" id="ltd-lang">
            <button type="button" class="admin-btn admin-btn-sm" data-lang="ar">AR</button>
            <button type="button" class="admin-btn admin-btn-sm" data-lang="en">EN</button>
          </div>
        </div>
      </div>
      <div class="ltd-preview-wrap">
        <p style="color:var(--ink-faint);font-size:.78rem;">Exactly how this will appear on the lectern:</p>
        <canvas id="ltd-canvas" width="${PREVIEW_W}" height="${PREVIEW_H}" class="ltd-canvas"></canvas>
      </div>
    </div>
    <div class="admin-modal-actions">
      <button class="admin-btn" data-cancel type="button">Cancel</button>
      <button class="admin-btn admin-btn-primary" id="ltd-save" type="button">Save</button>
    </div>
  `, {
    wide: true,
    onMount(modalEl, closeFn) {
      const canvas = modalEl.querySelector('#ltd-canvas');
      const ctx = canvas.getContext('2d');
      const arInput = modalEl.querySelector('#ltd-text-ar');
      const enInput = modalEl.querySelector('#ltd-text-en');

      function currentText() {
        const ar = arInput.value.trim();
        const en = enInput.value.trim();
        if (previewLang === 'ar') return ar || en;
        return en || ar;
      }

      function updateActiveStates() {
        modalEl.querySelectorAll('#ltd-align [data-align]').forEach((b) => b.classList.toggle('is-active', b.dataset.align === style.align));
        modalEl.querySelectorAll('#ltd-weight [data-weight]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.weight) === style.weight));
        modalEl.querySelectorAll('#ltd-lang [data-lang]').forEach((b) => b.classList.toggle('is-active', b.dataset.lang === previewLang));
      }

      function redraw() {
        drawLecternText(ctx, canvas.width, canvas.height, currentText(), style);
      }

      modalEl.querySelectorAll('#ltd-align [data-align]').forEach((btn) => {
        btn.addEventListener('click', () => { style.align = btn.dataset.align; updateActiveStates(); redraw(); });
      });
      modalEl.querySelectorAll('#ltd-weight [data-weight]').forEach((btn) => {
        btn.addEventListener('click', () => { style.weight = Number(btn.dataset.weight); updateActiveStates(); redraw(); });
      });
      modalEl.querySelectorAll('#ltd-lang [data-lang]').forEach((btn) => {
        btn.addEventListener('click', () => { previewLang = btn.dataset.lang; updateActiveStates(); redraw(); });
      });
      modalEl.querySelector('#ltd-size').addEventListener('input', (e) => {
        style.fontSize = Number(e.target.value);
        redraw();
      });
      arInput.addEventListener('input', redraw);
      enInput.addEventListener('input', redraw);

      updateActiveStates();
      redraw();
      // Canvas text doesn't repaint on its own once a @font-face finishes loading — redraw
      // once fonts are confirmed ready in case the very first paint fell back to a generic font.
      document.fonts?.ready.then(redraw);

      modalEl.querySelector('[data-cancel]').addEventListener('click', closeFn);
      modalEl.querySelector('#ltd-save').addEventListener('click', async () => {
        const ar = arInput.value.trim();
        const en = enInput.value.trim();
        work.lecternText = (ar || en) ? { ar, en } : null;
        work.lecternTextStyle = (ar || en) ? { ...style } : null;
        try {
          await saveFile('works');
          showToast('Caption saved');
          closeFn();
          onSaved?.();
        } catch (err) {
          showToast(`Save failed: ${err.message}`, { error: true });
        }
      });
    },
  });
}
