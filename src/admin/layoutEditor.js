import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { state, saveFile } from './state.js';
import { buildPanels } from '../data/model.js';
import { computeLayoutTransforms, widthForPanel, RX, RZ } from '../data/layoutMath.js';

// Scale + canvas size chosen so the hall (±34 x, ±25 z, see layoutMath.js) fits with a
// little breathing room around the edge for panels that sit right at the boundary.
const SCALE = 9.5;
const CANVAS_W = Math.round(RX * 2 * SCALE * 1.05);
const CANVAS_H = Math.round(RZ * 2 * SCALE * 1.05);
const CENTER_X = CANVAS_W / 2;
const CENTER_Y = CANVAS_H / 2;
const THICKNESS = 8; // px — real panels are only 0.12 units deep, invisible at this scale

function worldToCanvas(x, z) {
  return { cx: CENTER_X + x * SCALE, cy: CENTER_Y - z * SCALE };
}
function canvasDeltaToWorld(dx, dy) {
  return { dx: dx / SCALE, dz: -dy / SCALE };
}

function itemHtml(t) {
  const { cx, cy } = worldToCanvas(t.x, t.z);
  const w = Math.max(10, widthForPanel(t.panel) * SCALE);
  const rotDeg = t.rotY * (180 / Math.PI);
  return `
    <div class="le-item${t.touched ? ' is-touched' : ''}" data-id="${t.panel.id}"
         style="left:${cx}px;top:${cy}px;width:${w}px;height:${THICKNESS}px;margin-left:${-w / 2}px;margin-top:${-THICKNESS / 2}px;transform:rotate(${rotDeg}deg);"
         title="${t.panel.id}">
      <div class="le-front-dot"></div>
      <div class="le-rotate-handle" data-rotate></div>
      <span class="le-label">${t.panel.id}</span>
    </div>
  `;
}

export function openLayoutEditor() {
  const panels = buildPanels(state.works);
  const transforms = computeLayoutTransforms(panels, state.works.domains).map((t) => ({
    ...t,
    touched: !!t.panel.works.find((w) => w.floorPosition),
  }));
  const byId = new Map(transforms.map((t) => [t.panel.id, t]));

  // What every panel's position would be with *no* overrides at all — the auto-computed
  // angle for a given panel only depends on its own domain/order/adjacency, never on
  // whether other panels happen to have an override, so this is safe to compute once.
  const strippedPanels = panels.map((p) => ({
    ...p,
    works: p.works.map((w) => {
      if (!w.floorPosition) return w;
      const clone = { ...w };
      delete clone.floorPosition;
      return clone;
    }),
  }));
  const autoOnly = new Map(computeLayoutTransforms(strippedPanels, state.works.domains).map((t) => [t.panel.id, t]));

  openModal(`
    <h2>Gallery layout — bird's-eye view</h2>
    <p style="color:var(--ink-faint);font-size:.82rem;">
      Drag a panel to move it (left/right/forward/back), use the small handle to rotate it.
      Untouched panels stay on the automatic layout; only panels you move are saved as
      overrides. The dot marks the panel's front — where its lectern sits.
    </p>
    <div class="le-toolbar">
      <span id="le-selected-label" style="font-size:.85rem;color:var(--ink-faint);">No panel selected</span>
      <span class="admin-nav-spacer"></span>
      <button class="admin-btn admin-btn-sm" id="le-reset-selected" type="button" disabled>Reset selected to automatic</button>
      <button class="admin-btn admin-btn-sm admin-btn-danger" id="le-reset-all" type="button">Reset all to automatic</button>
    </div>
    <div class="le-canvas" id="le-canvas" style="width:${CANVAS_W}px;height:${CANVAS_H}px;">
      <div class="le-floor-guide"></div>
      <div class="le-center-dot" title="Logo"></div>
    </div>
    <div class="admin-modal-actions">
      <button class="admin-btn" data-cancel type="button">Cancel</button>
      <button class="admin-btn admin-btn-primary" id="le-save" type="button">Save</button>
    </div>
  `, {
    wide: true,
    onMount(modalEl, closeFn) {
      const canvas = modalEl.querySelector('#le-canvas');
      const selectedLabel = modalEl.querySelector('#le-selected-label');
      const resetSelectedBtn = modalEl.querySelector('#le-reset-selected');
      let selectedId = null;

      function updateSelectionUI() {
        canvas.querySelectorAll('.le-item').forEach((el) => {
          el.classList.toggle('is-selected', el.dataset.id === String(selectedId));
        });
        selectedLabel.textContent = selectedId ? `Selected: ${selectedId}` : 'No panel selected';
        resetSelectedBtn.disabled = !selectedId;
      }
      function selectItem(id) {
        selectedId = id;
        updateSelectionUI();
      }

      function wireItem(el) {
        const id = el.dataset.id;
        el.addEventListener('pointerdown', (e) => {
          if (e.target.closest('[data-rotate]')) return;
          e.preventDefault();
          selectItem(id);
          const t = byId.get(id);
          const startX = t.x, startZ = t.z;
          const startPX = e.clientX, startPY = e.clientY;
          const onMove = (e2) => {
            const { dx, dz } = canvasDeltaToWorld(e2.clientX - startPX, e2.clientY - startPY);
            t.x = startX + dx;
            t.z = startZ + dz;
            t.touched = true;
            const { cx, cy } = worldToCanvas(t.x, t.z);
            el.style.left = `${cx}px`;
            el.style.top = `${cy}px`;
            el.classList.add('is-touched');
          };
          const onUp = () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
        });

        el.querySelector('[data-rotate]').addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
          selectItem(id);
          const t = byId.get(id);
          const onMove = (e2) => {
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
            const { dx, dz } = canvasDeltaToWorld(e2.clientX - cx, e2.clientY - cy);
            t.rotY = Math.atan2(dx, dz);
            t.touched = true;
            el.style.transform = `rotate(${t.rotY * (180 / Math.PI)}deg)`;
            el.classList.add('is-touched');
          };
          const onUp = () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
        });
      }

      function renderAll() {
        canvas.querySelectorAll('.le-item').forEach((el) => el.remove());
        transforms.forEach((t) => canvas.insertAdjacentHTML('beforeend', itemHtml(t)));
        canvas.querySelectorAll('.le-item').forEach(wireItem);
        updateSelectionUI();
      }

      canvas.addEventListener('pointerdown', (e) => {
        if (e.target === canvas || e.target.classList.contains('le-floor-guide')) selectItem(null);
      });

      resetSelectedBtn.addEventListener('click', () => {
        if (!selectedId) return;
        const t = byId.get(selectedId);
        const auto = autoOnly.get(selectedId);
        t.x = auto.x; t.z = auto.z; t.rotY = auto.rotY; t.touched = false;
        renderAll();
        selectItem(selectedId);
      });

      modalEl.querySelector('#le-reset-all').addEventListener('click', () => {
        transforms.forEach((t) => {
          const auto = autoOnly.get(t.panel.id);
          t.x = auto.x; t.z = auto.z; t.rotY = auto.rotY; t.touched = false;
        });
        renderAll();
      });

      modalEl.querySelector('[data-cancel]').addEventListener('click', closeFn);
      modalEl.querySelector('#le-save').addEventListener('click', async () => {
        transforms.forEach((t) => {
          const primary = t.panel.works[0];
          if (t.touched) primary.floorPosition = { x: t.x, z: t.z, rotY: t.rotY };
          else delete primary.floorPosition;
        });
        try {
          await saveFile('works');
          showToast('Layout saved');
          closeFn();
        } catch (err) {
          showToast(`Save failed: ${err.message}`, { error: true });
        }
      });

      renderAll();
    },
  });
}
