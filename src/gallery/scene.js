import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Sky } from './stars.js';
import { createFloor } from './floor.js';
import { createDoors, updateDoors, resetDoors } from './doors.js';
import { createDome } from './dome.js';
import { createStudioEnvMap } from './studioEnv.js';
import { createGalleryEnvMap } from './galleryEnv.js';
import { createPanelStudioEnvMap } from './panelStudioEnv.js';
import { Logo } from './logo.js';
import { LiquidLogo, LOGO_LAYER, wantsLiquidLogo } from './liquidLogo.js';
import { buildLayout } from './layout.js';
import { buildPanels } from '../data/model.js';
import { createEffects, setupRenderer } from './effects.js';
import { getTier, TIER_SETTINGS } from './tier.js';
import { ImmersiveControls } from './controls.js';
import { PreviewControls } from './controlsPreview.js';
import { MobileControls, isTouchDevice } from './controlsMobile.js';
import { applyTheme } from './themes.js';
import { onLangChange } from '../ui/language.js';

// One-time LTC lookup-table setup RectAreaLight needs to shade correctly — has to run
// before any RectAreaLight is used, and only needs to happen once per page load.
RectAreaLightUniformsLib.init();

const EYE_HEIGHT = 1.6;
// Was 10. See the camera.position.set() call below for why; exact value tuned and
// measured against real renders (front, 3/4, and a mobile portrait aspect), not derived
// from the FOV math alone.
const LANDING_CAMERA_DISTANCE = 5;

// Real OS Fullscreen was dropped for one round, then brought back: without it, the
// browser chrome (address bar, especially on mobile) stays on screen and the experience
// reads as noticeably less immersive — pointer lock's "locked mouse-look" covers the
// mouse-capture half of what this mode is for, not the actual fullscreen half.
//
// The thing that made it worth dropping in the first place was real: a genuinely
// fullscreened element gets special browser-level stacking that overrides normal CSS
// z-index for anything outside its own subtree. #gallery-mobile-exit is already a child
// of #hero, so that was never actually the exit button's problem; #popup-root is a static
// child of <body> in the page markup, so it WAS outside the subtree whenever
// #gallery-viewport itself (not #hero) was the element getting fullscreened. Fullscreening
// #hero instead — it already contains the exit button — and moving #popup-root into #hero
// for the duration of immersive mode (see _moveInto/_restorePopupRoot below) keeps
// everything that needs to render on top inside the fullscreened subtree, without having
// to give up Fullscreen altogether. The actual popup-breaks-immersion bug was never really
// about fullscreenchange at all — it was pause() firing the same native 'unlock' event ESC
// does (see the suppression flag in controls.js), which has nothing to do with Fullscreen
// and stays fixed regardless of it.
function requestFullscreenSafely(el) {
  const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  return p ? p.catch(() => {}) : Promise.resolve();
}
function exitFullscreenSafely() {
  if (!document.fullscreenElement && !document.webkitFullscreenElement) return;
  const p = (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  p?.catch?.(() => {});
}

// Orchestrates the whole 3D gallery: sky, floor, logo, panel/lectern layout, both
// control schemes, post-processing and the render loop. One instance is shared
// between the hero's preview mode and its fullscreen immersive mode.
export class GalleryApp {
  constructor(container, { performanceTier = 'auto', logoAsset } = {}) {
    this.container = container;
    this.tierName = getTier(performanceTier);
    this.tier = TIER_SETTINGS[this.tierName];
    this.logoAsset = logoAsset || { type: 'placeholder', url: '' };
    this.isTouch = isTouchDevice();
    if (this.isTouch) this.container.classList.add('is-touch-ui');
    // The Fullscreen target: #hero, not #gallery-viewport (this.container) — see the
    // comment above requestFullscreenSafely() for why that distinction matters.
    this.heroEl = container.closest('.hero') || container.parentElement;
    this.popupRootEl = document.getElementById('popup-root');
    this.exitConfirmEl = document.getElementById('exit-confirm');
    this._bindExitConfirm();

    this.clock = new THREE.Clock();
    this.mode = 'preview';
    this.hidden = false;
    this.suspended = false;

    this._buildCore();
    this._bindResize();
    this._bindFullscreen();
  }

  _buildCore() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050506, 0.032);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 420);
    // Close enough that the logo reads as the landing page's focal point (~35-40% of
    // viewport height — vertical FOV is fixed regardless of aspect, so this holds on
    // mobile portrait too), while keeping its pedestal and some gallery depth in frame.
    this.camera.position.set(0, EYE_HEIGHT, LANDING_CAMERA_DISTANCE);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    setupRenderer(this.renderer, this.tier);
    this.renderer.setSize(w, h);
    this.renderer.domElement.tabIndex = -1;
    this.renderer.domElement.className = 'gallery-canvas';
    this.container.appendChild(this.renderer.domElement);

    // Ground colour was pure black — every gallery panel sits far from the logo's own
    // dedicated lights (those are aimed only at the logo, not the hall), so panels relied
    // entirely on their own fake "light pool"/edge-glow decals for any brightness at all;
    // anywhere those decals don't reach rendered as true unlit black, confirmed by a real
    // device screenshot of a panel's lower two-thirds reading flat black. A dim warm floor
    // bounce gives every surface a non-zero baseline, independent of any one decal's reach.
    // Raised again (ground 0x14100c→0x241c14, intensity 0.35→0.55) — still not enough on
    // a real device even after frosting the panel glass down (see panels.js).
    const hemi = new THREE.HemisphereLight(0x1a1a26, 0x241c14, 0.55);
    this.scene.add(hemi);

    // A small flat fill on top of the hemisphere — cheap (no direction/shadow cost, one
    // value added per fragment) and, unlike the hemisphere, doesn't fall toward zero on a
    // surface whose normal happens to point away from "up": every gallery panel standing
    // upright has its lit face pointing roughly sideways, not up, so it was getting less
    // of the hemisphere's own ground term than a flat floor would.
    this.scene.add(new THREE.AmbientLight(0x2a2620, 0.18));

    // A soft rectangular "studio panel" light aimed at the logo — the only punctual light
    // in the scene, everything else relies on the hemisphere + environment map. A point/
    // spot source only ever throws a small round hotspot on a glossy curved surface; a
    // broad area light throws the long, continuous highlight streak a real product-photo
    // softbox gives (what was missing against the reference render), because the lit
    // region on the surface is as wide as the light itself, not a single point.
    const keyLight = new THREE.RectAreaLight(0xfff2e0, 34, 3.4, 1.6);
    keyLight.position.set(1.6, 4.4, 3.4);
    keyLight.lookAt(0, 1.5, 0);
    this.scene.add(keyLight);
    this.keyLight = keyLight;

    // Small colored point lights around the logo, each producing its own localized
    // reflection/highlight on the curved surface — a single textured environment map gives
    // continuous color coverage, but real colored reflections on glass/chrome come from
    // distinct light sources at distinct positions, each catching the surface differently
    // as it curves. Intensities are low: these accent the key light's highlight, they don't
    // replace it.
    const accentLights = [
      { color: 0x2dd4ff, intensity: 6, pos: [-2.6, 1.0, 1.6] },   // cyan/blue, side-low
      { color: 0x34d399, intensity: 3, pos: [-1.2, 3.4, -1.8] },  // limited green, back-high
      { color: 0xe879f9, intensity: 2.5, pos: [2.2, 0.8, -1.2] }, // weak pink/violet, back-side
      { color: 0xffffff, intensity: 9, pos: [0.4, 2.6, 2.6] },    // small, intense — sharp secondary highlight
    ];
    this.logoAccents = accentLights.map(({ color, intensity, pos }) => {
      const light = new THREE.PointLight(color, intensity, 6, 2);
      light.position.set(...pos);
      this.scene.add(light);
      return light;
    });

    // A floating object with no shadow under it is one of the clearest "this isn't real"
    // cues a render can have, however good the object's own lighting is. RectAreaLight
    // (above) can't cast shadows in three.js, so a separate SpotLight aimed the same way
    // does that job instead — it doesn't need to look good as a light itself, only to
    // throw a correct shadow.
    if (this.tier.shadows !== false) {
      const shadowLight = new THREE.SpotLight(0xfff2e0, 10, 20, Math.PI / 6, 0.4, 1.2);
      shadowLight.position.set(1.6, 4.4, 3.4);
      shadowLight.target.position.set(0, 1.5, 0);
      shadowLight.castShadow = true;
      shadowLight.shadow.mapSize.set(1024, 1024);
      shadowLight.shadow.camera.near = 1;
      shadowLight.shadow.camera.far = 12;
      shadowLight.shadow.bias = -0.0015;
      // PCF's soft-shadow blur (the previous renderer.shadowMap.type) is a small, fixed-
      // count sample kernel — pushing its radius much past 3-4 starts banding rather than
      // actually reading as softer. Switched the renderer to VSMShadowMap (see effects.js)
      // specifically so a real, much larger, smooth blur radius is possible here.
      shadowLight.shadow.radius = 18;
      shadowLight.shadow.blurSamples = 25;
      this.scene.add(shadowLight, shadowLight.target);
    }

    this.sky = new Sky(this.tier.starCounts);
    this.scene.add(this.sky.group);

    const floor = createFloor(this.tier, { extraLayers: [LOGO_LAYER] });
    this.scene.add(floor.group);

    const { group: doorsGroup, doors } = createDoors();
    this.scene.add(doorsGroup);
    this.doors = doors;

    if (this.tier.shadows !== false) {
      // Transparent except where a shadow actually falls on it, layered just above the
      // floor's own speckle/edge-fade decals so it doesn't z-fight with them.
      const shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.ShadowMaterial({ opacity: 0.55 }),
      );
      shadowCatcher.rotation.x = -Math.PI / 2;
      shadowCatcher.position.y = 0.013;
      shadowCatcher.receiveShadow = true;
      this.scene.add(shadowCatcher);
    }

    // A neutral, gallery-track-lighting environment (see galleryEnv.js) — the generic
    // RoomEnvironment preset (a few plain box walls) had nothing bright or shaped enough
    // in it for the panels' glass to catch a real highlight from, which is why only the
    // logo (lit by its own dedicated shader/env) read as actual glass.
    this.envMap = createGalleryEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    const dome = createDome(this.envMap);
    this.scene.add(dome.group);
    this.dome = dome;

    // A dedicated studio-lighting environment for the classic logo specifically (see
    // studioEnv.js) — its glass/chrome needs a proper authored catch-light to reflect,
    // which the gallery itself (flat gray panels, mostly empty dark air) doesn't have.
    // Look 26 carries its own calibrated reflections and never reads this map (see
    // LiquidLogo#setEnvMap, a deliberate no-op) — skipping the bake entirely on the
    // common path (desktop, non-LOW tier) saves a real synchronous PMREM render this
    // constructor otherwise did unconditionally before the logo was even picked.
    this.studioEnvMap = wantsLiquidLogo({ tierName: this.tierName, isTouch: this.isTouch })
      ? null
      : createStudioEnvMap(this.renderer);

    const fx = createEffects(this.renderer, this.scene, this.camera, this.tier);
    this.composer = fx.composer;
    this.bloomPass = fx.bloomPass;
    this._setSize = fx.setSize;

    this.previewControls = new PreviewControls(this.camera, this.renderer.domElement);
    this.immersiveControls = null;
    this.mobileControls = null;

    onLangChange(() => this._onLangChange());
  }

  async populate(data) {
    this.data = data;
    applyTheme(data.site.theme, this.sky);

    this._installLogo();

    const panels = buildPanels(data.works);
    this.panels = panels;
    // PREVIEW (claude/c52-full-preview): one shared studio env map for every panel/lectern's
    // C5.2 glass and frame, built once here rather than per-panel (65x a PMREM render would
    // be prohibitively expensive) — same sharing principle as this.studioEnvMap for the logo.
    if (!this.panelEnv) this.panelEnv = createPanelStudioEnvMap(this.renderer);
    const { root, lecterns, panelMeshes } = buildLayout(panels, data.works.domains, this.panelEnv);
    this.layoutRoot = root;
    this.lecterns = lecterns;
    this.videoPanels = panelMeshes.filter((p) => p.userData.videoEls?.length);
    this.scene.add(root);

    const activateCb = (panel, target) => this.onActivate && this.onActivate(panel, target);
    const targetCb = (panel) => this.onTargetChange && this.onTargetChange(panel);

    if (this.isTouch) {
      this.mobileControls = new MobileControls(this.camera, this.container, {
        lecterns, onActivate: activateCb, onTargetChange: targetCb,
      });
    } else {
      this.immersiveControls = new ImmersiveControls(this.camera, this.renderer.domElement, {
        lecterns,
        onActivate: activateCb,
        onTargetChange: targetCb,
        onUnlock: () => this.exitImmersive(),
        onLock: () => this._onDesktopLockSuccess(),
        onLockError: () => this._onDesktopLockFailed(),
      });
      this.immersiveControls.pause();
    }
  }

  // The liquid crystal logo where the device can run it, the classic one everywhere else
  // and whenever the liquid one fails to load.
  _installLogo() {
    if (!wantsLiquidLogo(this)) {
      this._installClassicLogo();
      return;
    }
    const liquid = new LiquidLogo(this.renderer);
    this.logo = liquid;
    this.scene.add(liquid.group);
    this.camera.layers.enable(LOGO_LAYER);
    // The coloured accents exist for the classic logo's reflections. The liquid one lights
    // itself, and here they would only leave coloured spots on the pedestal.
    this._setColoredAccents(false);
    liquid.ready.catch((err) => {
      console.warn('[logo] liquid logo unavailable, using the classic one:', err);
      this.scene.remove(liquid.group);
      liquid.dispose();
      this._installClassicLogo();
    });
  }

  _installClassicLogo() {
    this._setColoredAccents(true);
    // Skipped at construction time whenever the liquid logo was the plan (it never reads
    // this map) — built lazily here for the one path that still needs it: a liquid-logo
    // load failure falling back to this classic one after the fact.
    if (!this.studioEnvMap) this.studioEnvMap = createStudioEnvMap(this.renderer);
    const logo = new Logo(this.renderer, this.logoAsset);
    this.logo = logo;
    this.scene.add(logo.group);
    logo.ready.then(() => {
      logo.setEnvMap(this.studioEnvMap);
      if (logo.mesh) logo.mesh.castShadow = true;
    });
  }

  _setColoredAccents(on) {
    this.logoAccents.forEach((light) => {
      if (light.color.r !== light.color.g || light.color.g !== light.color.b) light.visible = on;
    });
  }

  enterImmersive() {
    if (!this.immersiveControls && !this.mobileControls) return;
    if (this.mode === 'immersive') return; // already active, or a lock request is in flight

    if (this.isTouch) {
      this.container.classList.add('is-immersive');
      this.mode = 'immersive';
      this._moveInto(this.popupRootEl, this.heroEl);
      this._moveInto(this.exitConfirmEl, this.heroEl);
      requestFullscreenSafely(this.heroEl);
      this.mobileControls.syncLookFromCamera();
      this.mobileControls.setEnabled(true);
      this.onImmersiveEnter && this.onImmersiveEnter();
    } else {
      // Mode only flips to 'immersive' once the pointer lock request actually succeeds
      // (see _onDesktopLockSuccess) — flipping it here optimistically was the bug behind
      // "ESC then can't get back in without a refresh": if a re-lock attempt was silently
      // refused (browsers cool down right after an ESC-driven exit), mode was already
      // 'immersive' and the Enter-Gallery button stayed hidden with nothing listening.
      //
      // The 'is-immersive' class (hides the cursor over the viewport) must wait for that
      // same confirmation — adding it here unconditionally left the cursor invisible and
      // the Enter-Gallery button still showing (but doing nothing) whenever a lock request
      // silently stalled instead of firing 'lock' or 'pointerlockerror': nothing the visitor
      // could do looked like it worked, with no way out short of a refresh.
      //
      // Pointer lock needs to be requested synchronously inside the click handler, on the
      // real user gesture — not after an awaited promise (this used to chain it behind a
      // requestFullscreen() promise, which let the browser's gesture/"transient
      // activation" expire by the time the promise settled, so lock() ran with nothing
      // left and was silently refused).
      this.immersiveControls.resume();
      clearTimeout(this._lockTimeout);
      this._moveInto(this.popupRootEl, this.heroEl);
      this._moveInto(this.exitConfirmEl, this.heroEl);
      this.immersiveControls.lock();
      // Fired in parallel with lock(), same as before — never awaited/sequenced ahead of
      // it, for the same transient-activation reason documented just above.
      requestFullscreenSafely(this.heroEl);
      // Some browsers silently drop a pointer-lock request — neither 'lock' nor
      // 'pointerlockerror' ever fires — leaving the UI waiting forever with no visible
      // feedback. Treat a request that hasn't resolved either way within a few seconds
      // as failed, so the visitor gets back a working Enter-Gallery button instead of a
      // page that looks stuck.
      this._lockTimeout = setTimeout(() => {
        if (this.mode !== 'immersive') this._onDesktopLockFailed();
      }, 4000);
    }
  }

  _onDesktopLockSuccess() {
    clearTimeout(this._lockTimeout);
    this.mode = 'immersive';
    this.container.classList.add('is-immersive');
    this.onImmersiveEnter && this.onImmersiveEnter();
  }

  _onDesktopLockFailed() {
    clearTimeout(this._lockTimeout);
    this.container.classList.remove('is-immersive');
    this.immersiveControls.pause();
    exitFullscreenSafely();
    this._restorePopupRoot();
    this.onImmersiveExit && this.onImmersiveExit();
  }

  exitImmersive() {
    if (this.mode !== 'immersive') return;
    clearTimeout(this._lockTimeout);
    this.mode = 'preview';
    this.container.classList.remove('is-immersive');
    if (this.isTouch) this.mobileControls?.setEnabled(false);
    else this.immersiveControls?.pause();
    exitFullscreenSafely();
    this._restorePopupRoot();
    resetDoors(this.doors);
    // Walking around in immersive mode moves the camera, and PreviewControls now only
    // ever moves in direct response to a drag (no idle animation of its own — see that
    // file), so without resetting these explicitly the hero view would be left wherever
    // the visitor last stood/dragged instead of back on the exact starting frame.
    this.camera.position.set(0, EYE_HEIGHT, LANDING_CAMERA_DISTANCE);
    if (this.previewControls) {
      this.previewControls.yaw = 0;
      this.previewControls.pitch = 0;
      this.previewControls.targetYaw = 0;
      this.previewControls.targetPitch = 0;
    }
    this.onImmersiveExit && this.onImmersiveExit();
  }

  // Catches fullscreen being lost through something other than our own exitImmersive()
  // call — the OS's own fullscreen toggle, a browser shortcut, etc. Does NOT fire (and
  // can't conflict with) pause()'s popup handling: pause() only ever releases pointer
  // lock, never Fullscreen, specifically so a popup can't trip this listener.
  _bindFullscreen() {
    this._onFsChange = () => {
      const inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!inFs && this.mode === 'immersive') this.exitImmersive();
    };
    document.addEventListener('fullscreenchange', this._onFsChange);
    document.addEventListener('webkitfullscreenchange', this._onFsChange);
  }

  _moveInto(el, newParent) {
    if (!el || !newParent || el.parentElement === newParent) return;
    newParent.appendChild(el);
  }

  // #popup-root's only other position is as the last child of <body> (see index.html) —
  // appendChild there puts it straight back, no sibling bookkeeping needed. Safe to call
  // even if a popup happens to be open at the exact moment of the move: appendChild
  // relocates the existing node (and whatever popup.js has rendered inside it) rather than
  // recreating it, so nothing resets.
  _restorePopupRoot() {
    if (this.popupRootEl && this.popupRootEl.parentElement !== document.body) {
      document.body.appendChild(this.popupRootEl);
    }
    if (this.exitConfirmEl && this.exitConfirmEl.parentElement !== document.body) {
      document.body.appendChild(this.exitConfirmEl);
    }
  }

  // Shown instead of auto-exiting the instant a visitor reaches a door (see the
  // updateDoors() call in _tick) — pausing controls here mirrors popup.js's own
  // pause/resume pattern for the panel-detail popup (see pauseGalleryIfNeeded there),
  // the same fix already proven not to fight fullscreen/pointer lock.
  _bindExitConfirm() {
    if (!this.exitConfirmEl) return;
    document.getElementById('exit-confirm-yes')?.addEventListener('click', () => {
      this._hideExitConfirm();
      this.exitImmersive();
    });
    document.getElementById('exit-confirm-no')?.addEventListener('click', () => this._declineExit());
  }

  _showExitConfirm(door) {
    if (!this.exitConfirmEl) { this.exitImmersive(); return; }
    this._pendingExitDoor = door;
    this.exitConfirmEl.classList.add('is-open');
    if (this.isTouch) this.mobileControls?.setEnabled(false);
    else this.immersiveControls?.pause();
  }

  _hideExitConfirm() {
    if (!this.exitConfirmEl) return;
    this.exitConfirmEl.classList.remove('is-open');
    if (this.mode !== 'immersive') return;
    if (this.isTouch) this.mobileControls?.setEnabled(true);
    else { this.immersiveControls?.resume(); this.immersiveControls?.lock(); }
  }

  // "No": close the specific door that was approached (updateDoors()'s own
  // RESET_DISTANCE check would eventually do this too, but only once the visitor walks
  // back out of range — closing it the moment they decline reads far more deliberate)
  // and turn their view back toward the hall instead of leaving them staring at the door
  // they just said they don't want to go through.
  _declineExit() {
    if (this._pendingExitDoor) this._pendingExitDoor.userData.opening = false;
    this._pendingExitDoor = null;
    this._turnCameraToFaceGallery();
    this._hideExitConfirm();
  }

  // Levels out any pitch and points yaw at the hall's own center — same target every
  // door's own lookAt(0, 0, 0) in doors.js already uses, so "facing the gallery" means
  // the same thing here as it does there.
  _turnCameraToFaceGallery() {
    // A separate dummy Object3D's lookAt(), its quaternion decomposed and the resulting
    // yaw reapplied to the camera, measurably pointed the camera the WRONG way (verified
    // directly: the camera's own getWorldDirection() ended up opposite the dummy's) —
    // calling lookAt() straight on the real camera has none of that indirection and is
    // confirmed correct the same way.
    this.camera.lookAt(0, this.camera.position.y, 0);
    // lookAt() only moves the camera itself. PreviewControls/ImmersiveControls (desktop)
    // read straight off the camera's own quaternion on their next update/mousemove, so
    // nothing else is needed there — but MobileControls overwrites camera.rotation every
    // frame from its own stored yaw/pitch, which the lookAt() above never touched; without
    // this, the very next frame would snap the view right back to wherever it was facing
    // before. syncLookFromCamera() re-reads the camera's new (now correct) orientation
    // into that stored state.
    if (this.isTouch) this.mobileControls.syncLookFromCamera();
  }

  // Lets the popup open its "growing out of the glass panel" animation from the exact
  // screen point of the lectern that was activated, instead of a generic centered modal —
  // the strongest available cue that the popup is part of the scene, not a page you left it for.
  projectToScreen(object3D) {
    if (!object3D) return null;
    const vec = new THREE.Vector3();
    object3D.getWorldPosition(vec);
    vec.project(this.camera);
    const rect = this.container.getBoundingClientRect();
    return {
      x: rect.left + (vec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (1 - (vec.y * 0.5 + 0.5)) * rect.height,
    };
  }

  _onLangChange() {
    if (!this.layoutRoot) return;
    this.layoutRoot.traverse((obj) => {
      if (obj.userData?.refreshArt) obj.userData.refreshArt();
    });
  }

  _bindResize() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this._setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; });
  }

  start() {
    this.renderer.setAnimationLoop(() => this._tick());
  }

  _tick() {
    if (this.hidden || this.suspended) return;
    const dt = Math.min(this.clock.getDelta(), 0.1);
    const elapsed = this.clock.elapsedTime;

    this.sky.update(dt, elapsed, this.camera.position);
    // Spin only once a visitor is actually inside looking at it up close; on the landing
    // page it read as the logo wandering out of its own starting frame. The internal
    // liquid/shader motion is unaffected — it keeps running via this same update() call.
    if (this.logo?.mesh) this.logo.update(dt, elapsed, this.mode === 'immersive');

    if (this.mode === 'immersive') {
      if (this.isTouch) this.mobileControls?.update(dt);
      else this.immersiveControls?.update(dt);
      updateDoors(this.doors, dt, this.camera.position, (door) => this._showExitConfirm(door));
    } else {
      this.previewControls.update(dt);
    }

    this._updateVideoProximity();
    this.composer.render();
  }

  // Videos on panels play once you're close enough to actually watch them, and pause
  // when you walk away — no point decoding 65 panels' worth of video at once. The two
  // thresholds (rather than one) avoid rapid play/pause flicker right at the boundary.
  _updateVideoProximity() {
    if (!this.videoPanels?.length) return;
    const playDist = 7, pauseDist = 9;
    const tmp = this._videoProxVec || (this._videoProxVec = new THREE.Vector3());
    this.videoPanels.forEach((panelMesh) => {
      panelMesh.userData.videoEls.forEach(({ el, mesh }) => {
        mesh.getWorldPosition(tmp);
        const dist = tmp.distanceTo(this.camera.position);
        if (dist < playDist && el.paused) el.play().catch(() => {});
        else if (dist > pauseDist && !el.paused) el.pause();
      });
    });
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('fullscreenchange', this._onFsChange);
    document.removeEventListener('webkitfullscreenchange', this._onFsChange);
    this.logo?.dispose?.();
    this.previewControls.dispose();
    this.immersiveControls?.dispose();
    this.mobileControls?.dispose();
    this.videoPanels?.forEach((p) => p.userData.videoEls.forEach(({ el }) => {
      el.pause();
      el.removeAttribute('src');
      el.load();
      el.remove();
    }));
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
