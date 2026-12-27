import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { applySoftBoundary } from './boundary.js';

const EYE_HEIGHT = 1.6;
const MAX_SPEED = 3.5;
const RUN_SPEED = 5.5;
const ACCEL_RATE = 8;
const INTERACT_DISTANCE = 3.5;

// Desktop immersive mode: pointer-lock look (1:1, no smoothing — the library already
// applies mouse deltas directly to the euler each event) + accelerated/damped WASD
// movement in the camera's horizontal plane, frame-rate independent.
export class ImmersiveControls {
  constructor(camera, domElement, { lecterns = [], onActivate, onTargetChange, onUnlock, onLock, onLockError } = {}) {
    this.camera = camera;
    this.domElement = domElement;
    this.lecterns = lecterns;
    this.onActivate = onActivate;
    this.onTargetChange = onTargetChange;
    this.onUnlock = onUnlock;
    this.onLock = onLock;
    this.onLockError = onLockError;

    this.controls = new PointerLockControls(camera, domElement);
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(5);   // +85° up
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(175); // -85° down

    this.paused = false;
    this.move = { forward: false, back: false, left: false, right: false, run: false };
    this.speed = { right: 0, forward: 0 };

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = INTERACT_DISTANCE;
    this.currentTarget = null;

    this._buildReticle();
    this._bindEvents();
  }

  _buildReticle() {
    const wrap = document.createElement('div');
    wrap.className = 'reticle';
    wrap.innerHTML = '<span class="reticle__dot"></span>';
    this.domElement.parentElement.appendChild(wrap);
    this.reticleEl = wrap;
  }

  _bindEvents() {
    this._onKeyDown = (e) => this._setKey(e.code, true);
    this._onKeyUp = (e) => this._setKey(e.code, false);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    this._onLock = () => {
      this.domElement.classList.add('is-locked');
      if (this.onLock) this.onLock();
    };
    this._onUnlockEvt = () => {
      this.domElement.classList.remove('is-locked');
      this.move.forward = this.move.back = this.move.left = this.move.right = false;
      // pause() releases the OS pointer lock the exact same way ESC does (there's no
      // other way to let the mouse move freely for a popup), so this 'unlock' event
      // fires either way and can't tell them apart on its own. Without this flag, opening
      // a panel's popup from inside the gallery looked identical to the visitor pressing
      // ESC to leave — onUnlock() would fire and kick them all the way back out to the
      // landing view, which is exactly what made the popup feel like it broke immersion.
      if (this._suppressUnlockCallback) { this._suppressUnlockCallback = false; return; }
      if (this.onUnlock) this.onUnlock();
    };
    this.controls.addEventListener('lock', this._onLock);
    this.controls.addEventListener('unlock', this._onUnlockEvt);

    // If the browser silently refuses a lock request (e.g. right after an ESC-driven
    // exit, before its own cooldown clears), make sure we fall back cleanly instead of
    // leaving the UI stuck thinking it's active.
    this._onLockError = () => { if (this.onLockError) this.onLockError(); };
    document.addEventListener('pointerlockerror', this._onLockError);

    // Used to also call lock() here when not yet locked, so clicking the canvas directly
    // was a second, undocumented way into immersive mode alongside the Enter-Gallery
    // button — and an accidental one: a small preview-mode drag-to-look (see
    // controlsPreview.js) can still end in a stray native 'click' once released, silently
    // entering immersive with none of enterImmersive()'s own setup (Fullscreen, moving
    // #popup-root into #hero — see scene.js) run at all. The Enter-Gallery button is now
    // the one deliberate entry point; this only ever activates an already-targeted exhibit.
    this._onClick = () => {
      if (this.controls.isLocked && this.currentTarget) this._activate();
    };
    this.domElement.addEventListener('click', this._onClick);
  }

  _setKey(code, down) {
    switch (code) {
      case 'KeyW': case 'ArrowUp': this.move.forward = down; break;
      case 'KeyS': case 'ArrowDown': this.move.back = down; break;
      case 'KeyA': case 'ArrowLeft': this.move.left = down; break;
      case 'KeyD': case 'ArrowRight': this.move.right = down; break;
      case 'ShiftLeft': case 'ShiftRight': this.move.run = down; break;
      case 'KeyE': if (down && this.currentTarget) this._activate(); break;
      default: break;
    }
  }

  _activate() {
    if (!this.currentTarget || !this.onActivate) return;
    this.onActivate(this.currentTarget.userData.panel, this.currentTarget);
  }

  // Requesting a lock always means "we intend to be active" — clearing `paused` here
  // (rather than relying on every caller to remember `resume()` first) is what fixes the
  // bug where clicking the canvas directly to re-enter (instead of the Enter-Gallery
  // button) left `paused` stuck true: the lock would still succeed and mode would flip to
  // 'immersive' (mouse-look works, since PointerLockControls' own mousemove only checks
  // its internal isLocked), but update() kept silently skipping all WASD movement forever.
  lock() { this.paused = false; this.controls.lock(); }
  unlock() { this.controls.unlock(); }
  // Intentional, temporary release (popup open, tab hidden, etc.) — the caller means to
  // resume() + lock() again shortly and isn't asking to leave the gallery. See the
  // 'unlock' handler above for why that distinction has to be made here.
  pause() { this.paused = true; this._suppressUnlockCallback = true; this.unlock(); }
  resume() { this.paused = false; }
  setLecterns(lecterns) { this.lecterns = lecterns; }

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
      this.reticleEl.classList.toggle('is-active', !!hitLectern);
      if (this.onTargetChange) this.onTargetChange(hitLectern ? hitLectern.userData.panel : null);
    }
  }

  update(dt) {
    if (!this.controls.isLocked || this.paused) return;

    const speed = this.move.run ? RUN_SPEED : MAX_SPEED;
    let inputX = (this.move.right ? 1 : 0) - (this.move.left ? 1 : 0);
    let inputZ = (this.move.forward ? 1 : 0) - (this.move.back ? 1 : 0);
    const len = Math.hypot(inputX, inputZ);
    if (len > 1) { inputX /= len; inputZ /= len; }

    const lerp = Math.min(1, ACCEL_RATE * dt);
    this.speed.right += (inputX * speed - this.speed.right) * lerp;
    this.speed.forward += (inputZ * speed - this.speed.forward) * lerp;

    const posBefore = this.camera.position.clone();
    this.controls.moveRight(this.speed.right * dt);
    this.controls.moveForward(this.speed.forward * dt);
    this.camera.position.y = EYE_HEIGHT;
    applySoftBoundary(this.camera, posBefore);

    this._updateRaycast();
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.controls.removeEventListener('lock', this._onLock);
    this.controls.removeEventListener('unlock', this._onUnlockEvt);
    document.removeEventListener('pointerlockerror', this._onLockError);
    this.domElement.removeEventListener('click', this._onClick);
    this.reticleEl?.remove();
    this.controls.dispose();
  }
}
