import * as THREE from 'three';

const IDLE_YAW_SPEED = 0.008; // rad/s slow drift once the visitor lets go
const DRAG_DAMPING = 6;
const IDLE_DELAY = 2.5;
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
    };
    this.domElement.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
  }

  update(dt) {
    this.idleTimer += dt;
    if (!this.dragging && this.idleTimer > IDLE_DELAY) {
      this.targetYaw += IDLE_YAW_SPEED * dt;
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