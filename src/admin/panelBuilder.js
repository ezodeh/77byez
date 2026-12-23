import { openModal, confirmDialog } from './modal.js';
import { showToast, showProgressToast } from './toast.js';
import { saveFile } from './state.js';
import { api } from './api.js';
import { pick } from '../ui/language.js';
import { escapeHtml } from '../ui/format.js';
import { measureImageAspect, measureVideoAspect, fitAspectToBox } from '../data/mediaAspect.js';
import { detectEmbedType, embedThumbUrl, embedHostLabel, extractEmbedUrl } from '../data/embeds.js';
import { CUSTOM_WIDTH_RANGE, CUSTOM_HEIGHT_RANGE } from '../data/layoutMath.js';

// Matches the freeform area's aspect ratio computed in gallery/panels.js (panel width
// minus margins, panel height minus the title band) closely enough for editing — items
// are stored as 0-1 fractions, so a small aspect mismatch only ever shows up as a minor
// stretch, never a wrong position.
const CANVAS_W = 300;
const CANVAS_H = 445;

// The title band's own height and its gap above this canvas, as a fraction of the
// canvas's own height — derived from panels.js's real numbers (PANEL_HEIGHT=2.6,
// titleH=0.39, combined top margin+gap=0.32, content height=1.79) so the reserved-title
// strip shown above the canvas is proportioned exactly like the real 3D panel.
const TITLE_STRIP_H = Math.round(CANVAS_H * (0.39 / 1.79));
const TITLE_GAP_H = Math.round(CANVAS_H * (0.32 / 1.79));

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function itemMediaHtml(item) {
  if (item.type === 'text') {
    return `
      <div class="pb-text-content" data-text-display style="text-align:${item.align || 'center'};font-weight:${item.weight || 700};">${escapeHtml(item.text || '')}</div>
      <textarea class="pb-text-edit" data-text-edit style="text-align:${item.align || 'center'};font-weight:${item.weight || 700};"></textarea>
    `;
  }
  if (item.type === 'video') return `<video src="${item.src}" muted autoplay loop playsinline></video>`;
  if (item.type === 'youtube') {
    const thumb = embedThumbUrl(item);
    return `<img src="${thumb}" alt="" draggable="false" /><div class="pb-embed-badge">&#9658;</div>`;
  }
  // Instagram's own hotlinkable-thumbnail convention isn't reliable enough to build on —
  // it started getting blocked for third-party sites — so this shows the same reliable
  // host-label tile as any other generic embed. The real image still plays correctly for
  // visitors, since the popup uses Instagram's own sanctioned /embed/ iframe endpoint.
  if (item.type === 'embed' || item.type === 'instagram') {
    return `<div class="pb-embed-tile"><span>${escapeHtml(embedHostLabel(item.src))}</span></div><div class="pb-embed-badge">&#9658;</div>`;
  }
  return `<img src="${item.src}" alt="" draggable="false" />`;
}

function itemHtml(item) {
  return `
    <div class="pb-item" data-id="${item.id}" style="left:${item.x * 100}%;top:${item.y * 100}%;width:${item.w * 100}%;height:${item.h * 100}%;transform:rotate(${item.rot || 0}deg);">
      ${itemMediaHtml(item)}
      <div class="pb-handle pb-handle--rotate" data-rotate title="Rotate"></div>
      <div class="pb-handle pb-handle--resize" data-resize title="Resize"></div>
      <button class="pb-delete" data-delete type="button" title="Remove">&times;</button>
    </div>
  `;
}

export function openPanelBuilder(work, onSaved) {
  let items = JSON.parse(JSON.stringify(work.panelLayout || []));
  let nextId = items.reduce((m, it) => Math.max(m, Number(it.id) || 0), 0) + 1;
  let selectedId = null;
  let history = [JSON.parse(JSON.stringify(items))];
  let historyIndex = 0;

  openModal(`
    <h2>Panel builder — ${work.id}</h2>
    <p style="color:var(--ink-faint);font-size:.82rem;">
      Drag a photo, video or text to move it, the corner handle to resize, the top handle to rotate.
      Double-click text to edit it. Click empty space to deselect.
    </p>
    <div class="pb-toolbar">
      <button class="admin-btn admin-btn-sm" id="pb-add-photo" type="button">+ Photo</button>
      <button class="admin-btn admin-btn-sm" id="pb-add-video" type="button">+ Video (upload)</button>
      <button class="admin-btn admin-btn-sm" id="pb-add-text" type="button">+ Text</button>
      <input type="file" id="pb-photo-input" accept="image/*" style="display:none" />
      <input type="file" id="pb-video-input" accept="video/*" style="display:none" />
      <textarea class="admin-input" id="pb-embed-url" placeholder="Paste a link OR the platform's embed code (YouTube, Instagram, Vimeo, TikTok…)" style="width:250px;height:32px;resize:vertical;" rows="1"></textarea>
      <button class="admin-btn admin-btn-sm" id="pb-add-embed" type="button">+ Embed</button>
      <span class="admin-nav-spacer"></span>
      <button class="admin-btn admin-btn-sm" id="pb-undo" type="button" title="Undo (Ctrl+Z)">&#8630; Undo</button>
      <button class="admin-btn admin-btn-sm" id="pb-redo" type="button" title="Redo (Ctrl+Shift+Z)">&#8631; Redo</button>
      <button class="admin-btn admin-btn-sm admin-btn-danger" id="pb-delete-selected" type="button">Delete selected</button>
      <button class="admin-btn admin-btn-sm admin-btn-danger" id="pb-clear-all" type="button">Clear all</button>
    </div>
    <div class="pb-toolbar">
      <label style="color:var(--ink-faint);font-size:.82rem;display:flex;align-items:center;gap:6px;">
        Glass width (m)
        <input class="admin-input" id="pb-glass-width" type="number" min="${CUSTOM_WIDTH_RANGE[0]}" max="${CUSTOM_WIDTH_RANGE[1]}" step="0.1" placeholder="Auto" style="width:80px;" value="${work.panelWidth ?? ''}" />
      </label>
      <label style="color:var(--ink-faint);font-size:.82rem;display:flex;align-items:center;gap:6px;">
        Glass height (m)
        <input class="admin-input" id="pb-glass-height" type="number" min="${CUSTOM_HEIGHT_RANGE[0]}" max="${CUSTOM_HEIGHT_RANGE[1]}" step="0.1" placeholder="Auto" style="width:80px;" value="${work.panelHeight ?? ''}" />
      </label>
      <span style="color:var(--ink-faint);font-size:.78rem;">Leave blank for the default size</span>
    </div>
    <div class="pb-toolbar">
      <label style="color:var(--ink-faint);font-size:.82rem;display:flex;align-items:center;gap:6px;">
        <input type="checkbox" id="pb-title-hidden" ${work.titleHidden ? 'checked' : ''} />
        Hide title on glass
      </label>
      <label style="color:var(--ink-faint);font-size:.82rem;display:flex;align-items:center;gap:6px;">
        Title size
        <input class="admin-input" id="pb-title-scale" type="number" min="0.5" max="2" step="0.1" placeholder="Auto" style="width:80px;" value="${work.titleFontScale ?? ''}" />
      </label>
      <span style="color:var(--ink-faint);font-size:.78rem;">1 = default, lower shrinks, higher enlarges</span>
    </div>
    <div class="ltd-btn-group pb-text-toolbar" id="pb-text-toolbar" style="display:none;">
      <span style="color:var(--ink-faint);font-size:.78rem;align-self:center;margin-inline-end:4px;">Text:</span>
      <button type="button" class="admin-btn admin-btn-sm" data-align="left">Left</button>
      <button type="button" class="admin-btn admin-btn-sm" data-align="center">Center</button>
      <button type="button" class="admin-btn admin-btn-sm" data-align="right">Right</button>
      <button type="button" class="admin-btn admin-btn-sm" data-weight="400">Regular</button>
      <button type="button" class="admin-btn admin-btn-sm" data-weight="700">Bold</button>
    </div>
    <div class="pb-stage" style="width:${CANVAS_W}px;">
      <div class="pb-title-preview" id="pb-title-preview" style="height:${TITLE_STRIP_H}px;margin-bottom:${TITLE_GAP_H}px;">${escapeHtml(pick(work.title))}</div>
      <div class="pb-canvas" id="pb-canvas" style="width:${CANVAS_W}px;height:${CANVAS_H}px;"></div>
    </div>
    <div class="admin-modal-actions">
      <button class="admin-btn" data-cancel type="button">Cancel</button>
      <button class="admin-btn admin-btn-primary" id="pb-save" type="button">Save</button>
    </div>
  `, {
    wide: true,
    onMount(modalEl, closeFn) {
      const canvas = modalEl.querySelector('#pb-canvas');
      const undoBtn = modalEl.querySelector('#pb-undo');
      const redoBtn = modalEl.querySelector('#pb-redo');
      const textToolbar = modalEl.querySelector('#pb-text-toolbar');

      function findItem(id) {
        return items.find((it) => String(it.id) === String(id));
      }

      function updateUndoRedoButtons() {
        undoBtn.disabled = historyIndex <= 0;
        redoBtn.disabled = historyIndex >= history.length - 1;
      }

      function snapshot() {
        history = history.slice(0, historyIndex + 1);
        history.push(JSON.parse(JSON.stringify(items)));
        historyIndex = history.length - 1;
        updateUndoRedoButtons();
      }

      function restoreFromHistory() {
        items = JSON.parse(JSON.stringify(history[historyIndex]));
        nextId = items.reduce((m, it) => Math.max(m, Number(it.id) || 0), 0) + 1;
        selectedId = null;
        renderItems();
        updateUndoRedoButtons();
      }

      function undo() {
        if (historyIndex <= 0) return;
        historyIndex--;
        restoreFromHistory();
      }

      function redo() {
        if (historyIndex >= history.length - 1) return;
        historyIndex++;
        restoreFromHistory();
      }

      function syncTextToolbar() {
        const item = selectedId != null ? findItem(selectedId) : null;
        if (!item || item.type !== 'text') {
          textToolbar.style.display = 'none';
          return;
        }
        textToolbar.style.display = 'flex';
        textToolbar.querySelectorAll('[data-align]').forEach((b) => b.classList.toggle('is-active', b.dataset.align === (item.align || 'center')));
        textToolbar.querySelectorAll('[data-weight]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.weight) === (item.weight || 700)));
      }

      function updateSelectionClasses() {
        canvas.querySelectorAll('.pb-item').forEach((el) => {
          el.classList.toggle('is-selected', el.dataset.id === String(selectedId));
        });
      }

      function selectItem(id) {
        selectedId = id;
        updateSelectionClasses();
        syncTextToolbar();
      }

      function wireItem(el) {
        const id = el.dataset.id;
        const item = findItem(id);

        el.addEventListener('pointerdown', (e) => {
          if (e.target.closest('.pb-handle') || e.target.closest('.pb-delete')) return;
          // While this text item is actively being edited, let the click place a caret
          // normally instead of starting a drag.
          if (item.type === 'text' && e.target.closest('[data-text-edit]')) return;
          e.preventDefault();
          selectItem(id);
          const startLeft = item.x, startTop = item.y;
          const startX = e.clientX, startY = e.clientY;
          let moved = false;
          const onMove = (e2) => {
            moved = true;
            item.x = clamp(startLeft + (e2.clientX - startX) / CANVAS_W, 0, 1 - item.w);
            item.y = clamp(startTop + (e2.clientY - startY) / CANVAS_H, 0, 1 - item.h);
            el.style.left = `${item.x * 100}%`;
            el.style.top = `${item.y * 100}%`;
          };
          const onUp = () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            if (moved) snapshot();
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
        });

        el.querySelector('[data-resize]').addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
          selectItem(id);
          const startW = item.w, startH = item.h;
          const startX = e.clientX, startY = e.clientY;
          const onMove = (e2) => {
            item.w = clamp(startW + (e2.clientX - startX) / CANVAS_W, 0.06, 1 - item.x);
            item.h = clamp(startH + (e2.clientY - startY) / CANVAS_H, 0.06, 1 - item.y);
            el.style.width = `${item.w * 100}%`;
            el.style.height = `${item.h * 100}%`;
          };
          const onUp = () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            snapshot();
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
        });

        const rotateHandle = el.querySelector('[data-rotate]');
        rotateHandle.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
          selectItem(id);
          const onMove = (e2) => {
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const angle = Math.round(Math.atan2(e2.clientY - cy, e2.clientX - cx) * (180 / Math.PI) + 90);
            item.rot = angle;
            el.style.transform = `rotate(${angle}deg)`;
          };
          const onUp = () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            snapshot();
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
        });

        el.querySelector('[data-delete]').addEventListener('click', (e) => {
          e.stopPropagation();
          items = items.filter((it) => String(it.id) !== String(id));
          if (String(selectedId) === id) selectedId = null;
          renderItems();
          snapshot();
        });

        if (item.type === 'text') {
          const display = el.querySelector('[data-text-display]');
          const editArea = el.querySelector('[data-text-edit]');
          display.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            editArea.value = item.text || '';
            display.style.display = 'none';
            editArea.style.display = 'block';
            editArea.focus();
            editArea.select();
          });
          editArea.addEventListener('pointerdown', (e) => e.stopPropagation());
          editArea.addEventListener('blur', () => {
            item.text = editArea.value.trim();
            display.textContent = item.text;
            editArea.style.display = 'none';
            display.style.display = 'flex';
            snapshot();
          });
          editArea.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Escape') editArea.blur();
          });
        }
      }

      function renderItems() {
        canvas.innerHTML = items.map(itemHtml).join('');
        canvas.querySelectorAll('.pb-item').forEach(wireItem);
        updateSelectionClasses();
        syncTextToolbar();
      }

      canvas.addEventListener('pointerdown', (e) => {
        if (e.target === canvas) selectItem(null);
      });

      // New items are sized from the source media's own aspect ratio (not a fixed
      // guessed box) so they show at their real proportions instead of a stretch/crop.
      function addItem(type, src, naturalAspect = 1, extra = {}) {
        const { w, h } = fitAspectToBox(naturalAspect, CANVAS_W, CANVAS_H);
        const item = {
          id: nextId++, type, src,
          x: clamp(0.5 - w / 2, 0, 1 - w),
          y: clamp(0.32, 0, 1 - h),
          w, h, rot: 0,
          ...extra,
        };
        items.push(item);
        selectedId = item.id;
        renderItems();
        snapshot();
        return item;
      }

      const photoInput = modalEl.querySelector('#pb-photo-input');
      const videoInput = modalEl.querySelector('#pb-video-input');
      modalEl.querySelector('#pb-add-photo').addEventListener('click', () => photoInput.click());
      modalEl.querySelector('#pb-add-video').addEventListener('click', () => videoInput.click());

      async function handleUpload(input, type) {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        const progress = showProgressToast(`Uploading ${file.name}…`);
        try {
          const result = await api.upload(work.id, file, (frac) => progress.update(frac, `Uploading ${file.name}… ${Math.round(frac * 100)}%`));
          progress.done();
          const naturalAspect = type === 'video' ? await measureVideoAspect(result.path) : await measureImageAspect(result.path);
          addItem(type, result.path, naturalAspect);
        } catch (err) {
          progress.done();
          showToast(`Upload failed: ${err.message}`, { error: true });
        }
      }
      photoInput.addEventListener('change', () => handleUpload(photoInput, 'image'));
      videoInput.addEventListener('change', () => handleUpload(videoInput, 'video'));

      const embedInput = modalEl.querySelector('#pb-embed-url');
      modalEl.querySelector('#pb-add-embed').addEventListener('click', () => {
        const raw = embedInput.value.trim();
        if (!raw) return;
        const url = extractEmbedUrl(raw);
        if (!url) {
          showToast("Couldn't find a link in that — paste the post's URL or the platform's embed code", { error: true });
          return;
        }
        const type = detectEmbedType(url);
        addItem(type, url, type === 'instagram' ? 1 : 16 / 9);
        embedInput.value = '';
      });

      modalEl.querySelector('#pb-add-text').addEventListener('click', () => {
        const item = addItem('text', '', 2.4, { text: 'Text', align: 'center', weight: 700 });
        const editArea = canvas.querySelector(`.pb-item[data-id="${item.id}"] [data-text-edit]`);
        const display = canvas.querySelector(`.pb-item[data-id="${item.id}"] [data-text-display]`);
        if (editArea && display) {
          editArea.value = item.text;
          display.style.display = 'none';
          editArea.style.display = 'block';
          editArea.focus();
          editArea.select();
        }
      });

      textToolbar.querySelectorAll('[data-align]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = selectedId != null ? findItem(selectedId) : null;
          if (!item) return;
          item.align = btn.dataset.align;
          const content = canvas.querySelector(`.pb-item[data-id="${item.id}"] [data-text-display]`);
          if (content) content.style.textAlign = item.align;
          syncTextToolbar();
          snapshot();
        });
      });
      textToolbar.querySelectorAll('[data-weight]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = selectedId != null ? findItem(selectedId) : null;
          if (!item) return;
          item.weight = Number(btn.dataset.weight);
          const content = canvas.querySelector(`.pb-item[data-id="${item.id}"] [data-text-display]`);
          if (content) content.style.fontWeight = item.weight;
          syncTextToolbar();
          snapshot();
        });
      });

      modalEl.querySelector('#pb-delete-selected').addEventListener('click', () => {
        if (selectedId == null) return;
        items = items.filter((it) => String(it.id) !== String(selectedId));
        selectedId = null;
        renderItems();
        snapshot();
      });

      modalEl.querySelector('#pb-clear-all').addEventListener('click', () => {
        if (!items.length) return;
        if (!confirmDialog(`Remove all ${items.length} item(s) from this panel's canvas?`)) return;
        items = [];
        selectedId = null;
        renderItems();
        snapshot();
      });

      undoBtn.addEventListener('click', undo);
      redoBtn.addEventListener('click', redo);
      modalEl.addEventListener('keydown', (e) => {
        const isCtrlOrCmd = e.ctrlKey || e.metaKey;
        if (!isCtrlOrCmd) return;
        const key = e.key.toLowerCase();
        const isUndo = key === 'z' && !e.shiftKey;
        const isRedo = (key === 'z' && e.shiftKey) || key === 'y';
        if (!isUndo && !isRedo) return;
        const active = document.activeElement;
        if (active?.isContentEditable || active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        if (isRedo) redo(); else undo();
      });

      function readGlassSizeInput(id, range) {
        const raw = modalEl.querySelector(id).value.trim();
        if (!raw) return undefined;
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0) return undefined;
        return Math.min(range[1], Math.max(range[0], n));
      }

      const titleHiddenInput = modalEl.querySelector('#pb-title-hidden');
      const titleScaleInput = modalEl.querySelector('#pb-title-scale');
      const titlePreviewEl = modalEl.querySelector('#pb-title-preview');
      function syncTitlePreview() {
        titlePreviewEl.style.display = titleHiddenInput.checked ? 'none' : '';
        const scale = Number(titleScaleInput.value) || 1;
        titlePreviewEl.style.fontSize = `${14 * scale}px`;
      }
      titleHiddenInput.addEventListener('change', syncTitlePreview);
      titleScaleInput.addEventListener('input', syncTitlePreview);
      syncTitlePreview();

      modalEl.querySelector('[data-cancel]').addEventListener('click', closeFn);
      modalEl.querySelector('#pb-save').addEventListener('click', async () => {
        work.panelLayout = items;
        const glassWidth = readGlassSizeInput('#pb-glass-width', CUSTOM_WIDTH_RANGE);
        const glassHeight = readGlassSizeInput('#pb-glass-height', CUSTOM_HEIGHT_RANGE);
        if (glassWidth) work.panelWidth = glassWidth; else delete work.panelWidth;
        if (glassHeight) work.panelHeight = glassHeight; else delete work.panelHeight;
        work.titleHidden = titleHiddenInput.checked;
        const titleScale = Number(titleScaleInput.value);
        if (titleScale > 0 && titleScale !== 1) work.titleFontScale = Math.min(2, Math.max(0.5, titleScale));
        else delete work.titleFontScale;
        try {
          await saveFile('works');
          showToast('Panel saved');
          closeFn();
          onSaved?.();
        } catch (err) {
          showToast(`Save failed: ${err.message}`, { error: true });
        }
      });

      renderItems();
      updateUndoRedoButtons();
    },
  });
}
