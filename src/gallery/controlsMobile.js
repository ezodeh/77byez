import * as THREE from 'three';
import { applySoftBoundary } from './boundary.js';

const EYE_HEIGHT = 1.6;
const MAX_SPEED = 3.2;
const ACCEL_RATE = 8;
const LOOK_SENSITIVITY = 0.0032;
const PITCH_LIMIT = THREE.MathUtils.degToRad(80);
const INTERACT_DISTANCE = 3.5;
const JOYSTICK_RADIUS = 48;
const TAP_MAX_DURATION = 300;
const TAP_MAX_MOVE = 14;

export function isTouchDevice() {
  // Touch-event/maxTouchPoints presence alone can be ambiguous in some Android WebViews
  // and in-app browsers (reports 0 despite a real touchscreen) — pointer:coarse reflects
  // the primary input type directly and catches those cases. Any one signal is enough:
  // a false negative here routes the whole gallery to pointer-lock controls, which don't
  // work on a touchscreen at all (no real "lock the pointer" concept without a mouse).
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

// Left half = floating joystick (move), right half = drag-to-look + tap-to-activate.
// Reuses the same center-screen raycast as desktop so a lectern must be faced (not just
// tapped anywhere) before a tap activates it — consistent targeting model across inputs.
export class MobileControls {
  constructor(camera, container, { lecterns = [], onActivate, onTargetChange } = {}) {
    this.camera = camera;
    this.container = container;
    this.lecterns = lecterns;
    this.onActivate = onActivate;
    this.onTargetChange = onTargetChange;

    this.enabled = false;
    this.moveTouchId = null;
    this.lookTouchId = null;
    this.moveVector = { x: 0, y: 0 };
    this.speed = { right: 0, forward: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.lookStart = { x: 0, y: 0, time: 0, moved: 0 };

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = INTERACT_DISTANCE;
    this.currentTarget = null;

    this._buildUI();
    this._bindEvents();
  }

  _buildUI() {
    this.moveZone = document.createElement('div');
    this.moveZone.className = 'mobile-zone mobile-zone--move';
    this.lookZone = document.createElement('div');
    this.lookZone.className = 'mobile-zone mobile-zone--look';
    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'mobile-joystick';
    this.joystickBase.innerHTML = '<div class="mobile-joystick__thumb"></div>';
    this.joystickThumb = this.joystickBase.querySelector('.mobile-joystick__thumb');

    this.moveZone.appendChild(this.joystickBase);
    this.container.appendChild(this.moveZone);
    this.container.appendChild(this.lookZone);
    this.setEnabled(false);
  }

  setEnabled(on) {
    this.enabled = on;
    this.moveZone.style.display = on ? '' : 'none';
    this.lookZone.style.display = on ? '' : 'none';
    if (!on) this._resetMove();
  }

  setLecterns(lecterns) { this.lecterns = lecterns; }
  syncLookFromCamera() {
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = euler.x;
  }

  _resetMove() {
    this.moveTouchId = null;
    this.moveVector = { x: 0, y: 0 };
    this.joystickBase.classList.remove('is-active');
    this.joystickThumb.style.transform = 'translate(0,0)';
  }

  // The joystick's own fixed screen position (see .mobile-joystick in gallery.css) — read
  // fresh per touch rather than cached, so it stays correct across resizes/orientation
  // changes without needing its own listener.
  _joystickCenter() {
    const rect = this.joystickBase.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  _bindEvents() {
    this.moveZone.addEventListener('touchstart', (e) => this._onMoveStart(e), { passive: false });
    this.moveZone.addEventListener('touchmove', (e) => this._onMoveMove(e), { passive: false });
    this.moveZone.addEventListener('touchend', (e) => this._onMoveEnd(e));
    this.moveZone.addEventListener('touchcancel', (e) => this._onMoveEnd(e));

    this.lookZone.addEventListener('touchstart', (e) => this._onLookStart(e), { passive: false });
    this.lookZone.addEventListener('touchmove', (e) => this._onLookMove(e), { passive: false });
    this.lookZone.addEventListener('touchend', (e) => this._onLookEnd(e));
    this.lookZone.addEventListener('touchcancel', (e) => { this.lookTouchId = null; });
  }

  _onMoveStart(e) {
    e.preventDefault();
    if (this.moveTouchId !== null) return;
    const touch = e.changedTouches[0];
    this.moveTouchId = touch.identifier;
    // Used to snap the joystick's own base to wherever the finger first landed — a visitor
    // disliked that it "teleported" around instead of staying put, like a real fixed D-pad.
    // The base now has one constant screen position (gallery.css); only the thumb moves,
    // relative to that fixed center, however far from it the touch actually started.
    this.joystickOrigin = this._joystickCenter();
    this.joystickBase.classList.add('is-active');
  }

  _onMoveMove(e) {
    e.preventDefault();
    const touch = [...e.changedTouches].find((t) => t.identifier === this.moveTouchId);
    if (!touch) return;
    const dx = touch.clientX - this.joystickOrigin.x;
    const dy = touch.clientY - this.joystickOrigin.y;
    const dist = Math.min(JOYSTICK_RADIUS, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const cx = Math.cos(angle) * dist;
    const cy = Math.sin(angle) * dist;
    this.joystickThumb.style.transform = `translate(${cx}px, ${cy}px)`;
    this.moveVector = { x: cx / JOYSTICK_RADIUS, y: -cy / JOYSTICK_RADIUS };
  }

  _onMoveEnd(e) {
    const touch = [...e.changedTouches].find((t) => t.identifier === this.moveTouchId);
    if (!touch) return;
    this._resetMove();
  }

  _onLookStart(e) {
    e.preventDefault();
    if (this.lookTouchId !== null) return;
    const touch = e.changedTouches[0];
    this.lookTouchId = touch.identifier;
    this.lookStart = { x: touch.clientX, y: touch.clientY, time: performance.now(), moved: 0 };
    this._lastLook = { x: touch.clientX, y: touch.clientY };
  }

  _onLookMove(e) {
    e.preventDefault();
    const touch = [...e.changedTouches].find((t) => t.identifier === this.lookTouchId);
    if (!touch) return;
    const dx = touch.clientX - this._lastLook.x;
    const dy = touch.clientY - this._lastLook.y;
    this._lastLook = { x: touch.clientX, y: touch.clientY };
    this.lookStart.moved += Math.hypot(dx, dy);
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * LOOK_SENSITIVITY, -PITCH_LIMIT, PITCH_LIMIT);
  }

  _onLookEnd(e) {
    const touch = [...e.changedTouches].find((t) => t.identifier === this.lookTouchId);
    if (!touch) return;
    this.lookTouchId = null;
    const duration = performance.now() - this.lookStart.time;
    if (duration < TAP_MAX_DURATION && this.lookStart.moved < TAP_MAX_MOVE && this.currentTarget) {
      this.onActivate && this.onActivate(this.currentTarget.userData.panel, this.currentTarget);
    }
  }

  _updateRaycast() {
    if (!this.lecterns.length) return;
    this.raycaster.set(this.camera.position, this.camera.getWorldDirection(new THREE.Vector3()));
    const hits = this.raycaster.intersectObjects(this.lecterns, true);
    let hitLectern = null;
    if (hits.length) {
      let obj = hits[0].object;
      while (obj && !obj.userData.isLectern) obj = obj.parent;
      if (obj) hitLectern = obj;
    }
    if (hitLectern !== this.currentTarget) {
      if (this.currentTarget) this.currentTarget.userData.setHighlighted(false);
      if (hitLectern) hitLectern.userData.setHighlighted(true);
      this.currentTarget = hitLectern;
      this.onTargetChange && this.onTargetChange(hitLectern ? hitLectern.userData.panel : null);
    }
  }

  update(dt) {
    if (!this.enabled) return;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    const speed = MAX_SPEED;
    const lerp = Math.min(1, ACCEL_RATE * dt);
    this.speed.right += (this.moveVector.x * speed - this.speed.right) * lerp;
    this.speed.forward += (this.moveVector.y * speed - this.speed.forward) * lerp;

    const posBefore = this.camera.position.clone();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).setY(0).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).setY(0).normalize();
    this.camera.position.addScaledVector(forward, this.speed.forward * dt);
    this.camera.position.addScaledVector(right, this.speed.right * dt);
    this.camera.position.y = EYE_HEIGHT;
    applySoftBoundary(this.camera, posBefore);

    this._updateRaycast();
  }

  dispose() {
    this.moveZone.remove();
    this.lookZone.remove();
  }
}
