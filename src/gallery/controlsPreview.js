import * as THREE from 'three';

const IDLE_SWAY_SPEED = 0.09; // rad/s of phase — a slow sway, not a spin
const IDLE_SWAY_RANGE = 0.12; // rad either side of dead-ahead (still frames the logo)
const DRAG_DAMPING = 6;
const IDLE_DELAY = 2.5;
const RECENTER_DAMPING = 0.8; // pitch settles back toward level, same easing shape as drag
const PITCH_LIMIT = 0.32;

// Hero viewport mode: gentle damped drag-to-look (never 1:1 — that's immersive-only),
// slow idle drift when untouched, and page scroll left completely alone.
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
    this.idleTimer = 0;
    this.swayPhase = 0;
    this._bind();
  }

  _bind() {
    this._onDown = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return; // leave touch scroll untouched
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.last.x = e.clientX;
      this.last.y = e.clientY;
      this.idleTimer = 0;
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
      this.idleTimer = 0;
    };
    this._onUp = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.idleTimer = 0; // full grace period before the sway resumes, not a same-frame snap
    };
    this.domElement.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
  }

  update(dt) {
    this.idleTimer += dt;
    if (!this.dragging && this.idleTimer > IDLE_DELAY) {
      // A slow bounded sway around dead-ahead (where the logo sits), not an open-ended
      // drift — the old version just kept accumulating yaw forever once idle, so a visitor
      // who stopped touching the hero would eventually find the camera had wandered past
      // the logo entirely with nothing pulling it back into frame.
      this.swayPhase += IDLE_SWAY_SPEED * dt;
      this.targetYaw = Math.sin(this.swayPhase) * IDLE_SWAY_RANGE;
      // Pitch has no idle target of its own (a manual drag just leaves it wherever it was
      // let go) — settle it back toward level so the resting shot keeps the logo centered
      // vertically too, not just horizontally.
      this.targetPitch += (0 - this.targetPitch) * (1 - Math.exp(-RECENTER_DAMPING * dt));
    } else if (this.dragging) {
      this.swayPhase = 0; // resume the sway from center next time it goes idle, not mid-arc
    }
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
