import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Sky } from './stars.js';
import { createFloor } from './floor.js';
import { createDome } from './dome.js';
import { Logo } from './logo.js';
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

// Fullscreen is a nice-to-have for immersive mode, never load-bearing — a rejected
// promise (permissions policy, no user-gesture in some embedding context, etc.) should
// never surface as an unhandled rejection or block the pointer-lock flow. Returns a
// promise that always resolves (never rejects) once the attempt has settled either way,
// so callers can wait for it instead of firing a second browser permission request
// (pointer lock) while this one is still transitioning — requesting both at once races,
// and losing that race is what made the first click "only" go fullscreen.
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
    this.camera.position.set(0, EYE_HEIGHT, 10);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    setupRenderer(this.renderer, this.tier);
    this.renderer.setSize(w, h);
    this.renderer.domElement.tabIndex = -1;
    this.renderer.domElement.className = 'gallery-canvas';
    this.container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0x1a1a26, 0x000000, 0.35);
    this.scene.add(hemi);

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

    // Plain bright, unlit cards with no light-emitting behavior of their own — placed high
    // enough to stay outside the preview camera's normal framing (verified by render, not
    // just by the angle math). Their only job is to exist as something bright and
    // rectangular for the logo's baked environment map to reflect: a real RectAreaLight
    // illuminates a surface directly, but what actually produces the long, continuous
    // streak highlight a studio product photo gets is the surface *reflecting the visible
    // shape of the softbox itself* — that needs a reflected object, not just a light.
    const reflectionCards = [
      { pos: [5, 24, -4], size: [10, 5], color: 0xfff6ea },
      { pos: [-12, 20, 6], size: [9, 4.5], color: 0xeaf2ff },
    ];
    reflectionCards.forEach(({ pos, size, color }) => {
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(size[0], size[1]),
        new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false }),
      );
      card.position.set(...pos);
      card.lookAt(0, 1.5, 0);
      this.scene.add(card);
    });

    this.sky = new Sky(this.tier.starCounts);
    this.scene.add(this.sky.group);

    const floor = createFloor(this.tier);
    this.scene.add(floor.group);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envMap;

    const dome = createDome(this.envMap);
    this.scene.add(dome.group);
    this.dome = dome;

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

    this.logo = new Logo(this.renderer, this.logoAsset);
    this.scene.add(this.logo.group);
    this.logo.ready.then(() => this._bakeLogoEnvironment());

    const panels = buildPanels(data.works);
    this.panels = panels;
    const { root, lecterns, panelMeshes } = buildLayout(panels, data.works.domains);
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

  // Replaces the logo's generic RoomEnvironment reflection with one baked from the actual
  // gallery (panels, reflective floor, sky) as seen from the origin — where the centerpiece
  // sits — so its glass/chrome shows the real surrounding space instead of an empty studio.
  // One-time bake, not a live probe: a PMREM convolution is too heavy to repeat every frame,
  // and nothing it would capture (panel layout, floor, sky) moves after populate() builds it.
  // The logo itself is hidden for the capture so it doesn't reflect its own unlit backside.
  _bakeLogoEnvironment() {
    if (!this.logo?.mesh) return;
    const { mesh, shellMesh } = this.logo;
    const meshVisible = mesh.visible;
    const shellVisible = shellMesh ? shellMesh.visible : false;
    mesh.visible = false;
    if (shellMesh) shellMesh.visible = false;

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.galleryEnvMap = pmrem.fromScene(this.scene, 0.035).texture;
      pmrem.dispose();
      this.logo.setEnvMap(this.galleryEnvMap);
    } catch (err) {
      console.warn('[scene] gallery env bake failed, falling back to room environment:', err);
      this.logo.setEnvMap(this.envMap);
    } finally {
      mesh.visible = meshVisible;
      if (shellMesh) shellMesh.visible = shellVisible;
    }
  }

  enterImmersive() {
    if (!this.immersiveControls && !this.mobileControls) return;
    if (this.mode === 'immersive') return; // already active, or a lock request is in flight
    this.container.classList.add('is-immersive');

    if (this.isTouch) {
      requestFullscreenSafely(this.container);
      this.mode = 'immersive';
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
      // Requesting pointer lock only after the fullscreen promise settles (rather than
      // firing both in the same click) matters: some browsers reject a pointer-lock
      // request made while a fullscreen transition is still in flight, since entering
      // fullscreen itself changes/recreates the element's rendering context. Firing them
      // together meant the very first click often got fullscreen but not the lock —
      // reading as "click again to actually enter."
      this.immersiveControls.resume();
      requestFullscreenSafely(this.container).then(() => this.immersiveControls.lock());
    }
  }

  _onDesktopLockSuccess() {
    this.mode = 'immersive';
    this.onImmersiveEnter && this.onImmersiveEnter();
  }

  _onDesktopLockFailed() {
    this.container.classList.remove('is-immersive');
    this.immersiveControls.pause();
    exitFullscreenSafely();
    this.onImmersiveExit && this.onImmersiveExit();
  }

  exitImmersive() {
    if (this.mode !== 'immersive') return;
    this.mode = 'preview';
    this.container.classList.remove('is-immersive');
    if (this.isTouch) this.mobileControls?.setEnabled(false);
    else this.immersiveControls?.pause();
    exitFullscreenSafely();
    this.onImmersiveExit && this.onImmersiveExit();
  }

  _bindFullscreen() {
    this._onFsChange = () => {
      const inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!inFs && this.mode === 'immersive') this.exitImmersive();
    };
    document.addEventListener('fullscreenchange', this._onFsChange);
    document.addEventListener('webkitfullscreenchange', this._onFsChange);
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

    this.sky.update(dt, elapsed);
    if (this.logo?.mesh) this.logo.update(dt, elapsed);

    if (this.mode === 'immersive') {
      if (this.isTouch) this.mobileControls?.update(dt);
      else this.immersiveControls?.update(dt);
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
