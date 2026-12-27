import * as THREE from 'three';

const DRAG_DAMPING = 6;
const PITCH_LIMIT = 0.32;

// Hero viewport mode: gentle damped drag-to-look (never 1:1 — that's immersive-only).
// This used to also add a slow idle sway/drift once untouched, meant to read as "alive" —
// a visitor read it instead as the whole scene restlessly turning on its own, on top of the
// logo's own rotation (see scene.js's spin gating). The internal liquid motion inside the
// logo is the intended "alive" cue; the camera itself now only ever moves in direct
// response to an actual drag, and simply holds still otherwise — including right after
// exitImmersive() resets yaw/pitch to 0, so returning from the gallery lands back on
// exactly the same still frame the page first loaded with, not a few seconds away from it.
export class PreviewControls {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.dragging = false;
    this.pointerId = null;
    this.last = { x: 0, y: 0 };
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.yaw = 0;
    this.pitch = 0;
    this._bind();
  }

  _bind() {
    this._onDown = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return; // leave touch scroll untouched
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.last.x = e.clientX;
      this.last.y = e.clientY;
      this.domElement.setPointerCapture?.(e.pointerId);
    };
    this._onMove = (e) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.last.x;
      const dy = e.clientY - this.last.y;
      this.last.x = e.clientX;
      this.last.y = e.clientY;
      this.targetYaw -= dx * 0.0022;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - dy * 0.0022, -PITCH_LIMIT, PITCH_LIMIT);
    };
    this._onUp = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.dragging = false;
    };
    this.domElement.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
  }

  update(dt) {
    const lerp = 1 - Math.exp(-DRAG_DAMPING * dt);
    this.yaw += (this.targetYaw - this.yaw) * lerp;
    this.pitch += (this.targetPitch - this.pitch) * lerp;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
  }
}
