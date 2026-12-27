// The liquid crystal 77 (Look 26). Same interface as Logo in logo.js: group, mesh, ready,
// setEnvMap(), update(). The approved simulation and shader live in liquidLook26.js and are
// used unchanged; this file loads the shape and fits it into the gallery.
import * as THREE from 'three';
import { createLiquid, VIEW_FRAG, HEAD } from './liquidLook26.js';
import { preloadLiquidAssets } from './liquidAssetPreload.js';

const TARGET_HEIGHT = 2.2;

// Its own layer, which only the visitor's camera sees: the floor mirror's camera does not,
// so no colour lands on the floor around the logo.
export const LOGO_LAYER = 1;

// Used to also require !isTouch — phones and tablets kept the classic logo regardless of
// tier, since the liquid one's ray-marched shader had never been measured on real mobile
// GPUs. Now gated the same way as desktop: the tierName check already exists specifically
// to exclude underpowered devices, touch or not, so a separate blanket touch exclusion on
// top of it was just giving touch devices a worse experience than an equally-weak laptop
// would get. ?logo=liquid and ?logo=classic still override everything below, for a manual
// fallback if a specific real device turns out not to cope.
export function wantsLiquidLogo({ tierName }) {
  const forced = new URLSearchParams(window.location.search).get('logo');
  if (forced === 'classic') return false;
  if (typeof DecompressionStream === 'undefined') return false;
  if (forced === 'liquid') return true;
  return tierName !== 'LOW';
}

/* The coloured pool that the site draws on the floor under the logo is left out here on purpose: nothing may show around the logo.
   buildPedestal: copied word for word from the site's logo.js, which does not export it. */
function buildPedestal() {
  const geo = new THREE.CylinderGeometry(0.9, 1.02, 0.35, 56);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.4, metalness: 0.25 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.175;
  return mesh;
}
/* Reads the R1c glass GLB. The node rotation is applied once, both glyphs keep their common origin. */
function readGlass(buf) {
  const dv = new DataView(buf), jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const acc = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], o = 28 + jl + (v.byteOffset || 0) + (a.byteOffset || 0); return new T(buf.slice(o, o + a.count * (a.type === 'VEC3' ? 3 : 1) * T.BYTES_PER_ELEMENT)) };
  const pos = [], nor = [], idx = []; let base = 0;
  J.nodes.forEach(n => {
    const p = J.meshes[n.mesh].primitives[0], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(acc(p.attributes.POSITION), 3)); g.setAttribute('normal', new THREE.BufferAttribute(acc(p.attributes.NORMAL), 3));
    g.applyQuaternion(new THREE.Quaternion(...n.rotation));
    pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array); idx.push(acc(p.indices).map(v => v)); idx.at(-1).base = base; base += g.attributes.position.count;
  });
  const join = (L, T) => { const o = new T(L.reduce((s, a) => s + a.length, 0)); let k = 0; for (const a of L) { o.set(a, k); k += a.length } return o };
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(join(pos, Float32Array), 3)); out.setAttribute('normal', new THREE.BufferAttribute(join(nor, Float32Array), 3));
  out.setIndex(new THREE.BufferAttribute(join(idx.map(a => Uint32Array.from(a, v => v + a.base)), Uint32Array), 1)); out.computeBoundingBox(); return out;
}

export class LiquidLogo {
  constructor(renderer) {
    this.group = new THREE.Group(); this.group.name = 'logo-centerpiece';
    this.renderer = renderer; this.mesh = null; this.token = 0; this.debt = 0; this.captures = 0; this.stepsRun = 0; this.seen = '';
    this.ready = this._build();
  }

  async _build() {
    this.group.add(buildPedestal());
    // Reuses main.js's speculative preload (started before the site's own data fetch,
    // in parallel) when it already got here first — never fetches twice.
    const [meta, sg, sc, glb] = await preloadLiquidAssets();
    if (this.disposed) return;
    const R = this.renderer, L = this.liquid = createLiquid(R.getContext(), meta, sg, sc); R.resetState();
    const raw = (t, T) => { const x = new T(); const p = R.properties.get(x); p.__webglTexture = t; p.__webglInit = true; return x };   // simulation textures, made with raw WebGL in the same context
    this.back = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, blending: THREE.NoBlending,   // NoBlending: the alpha 0 below is a mark for effects.js, not transparency.
      // transparent like the site's logo: kept out of the picture that the frosted panels blur, so it cannot tint them
      uniforms: { Q: { value: raw(L.shownTexture(), THREE.Texture) }, B: { value: raw(L.shapeTexture, THREE.Data3DTexture) }, V: { value: new THREE.Matrix3() }, eye: { value: new THREE.Vector3() }, B0: { value: new THREE.Vector3(...meta.origin.map(x => x - meta.spacing / 2)) }, B1: { value: new THREE.Vector3(...meta.size.map(n => 1 / (n * meta.spacing))) }, glow: { value: 1 }, empty: { value: 0 }, KK: { value: raw(L.strokeTexture, THREE.Texture) }, pxs: { value: .002 }, detail: { value: L.par.detail ?? 1 }, noise: { value: L.par.noise ?? 1 }, nt: { value: 0 }, mode: { value: 0 }, behind: { value: this.back.texture }, MVP: { value: new THREE.Matrix4() }, fogD: { value: 0 }, fogC: { value: new THREE.Color(0) } },
      vertexShader: 'precision highp float;in vec3 position;in vec3 normal;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;out vec3 n;out vec3 w;out float vz;void main(){w=position;n=normal;vec4 e=viewMatrix*modelMatrix*vec4(position,1);vz=-e.z;gl_Position=projectionMatrix*e;}',
      fragmentShader: HEAD.replace(/#version 300 es\s*/, '') + VIEW_FRAG.replace('void main()', 'void look()') + 'void main(){look();o.a=0.;}',
    });
    const g = readGlass(glb), b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), s = TARGET_HEIGHT / (b.max.y - b.min.y), m = new THREE.Mesh(g, this.mat);
    m.scale.setScalar(s); m.position.set(-c.x * s, 0.35 + TARGET_HEIGHT / 2 - c.y * s, -c.z * s);   // same height and centre as the site's logo
    m.onBeforeRender = (r, scene, camera) => this._before(r, scene, camera);
    m.layers.set(LOGO_LAYER);
    this.group.add(m); this.mesh = m;
  }

  /* Called for every camera that draws the logo, so each view gets its own eye position and its own picture of what lies behind. */
  _before(r, scene, camera) {
    const u = this.mat.uniforms, m = this.mesh, mv = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld), s = m.matrixWorld.getMaxScaleOnAxis();
    u.V.value.setFromMatrix4(mv).multiplyScalar(1 / s); u.eye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(m.matrixWorld.clone().invert());
    u.MVP.value.multiplyMatrices(camera.projectionMatrix, mv); u.fogD.value = scene.fog?.density || 0; if (scene.fog) u.fogC.value.copy(scene.fog.color);
    // size of one screen pixel at the logo, in the logo's own units: the glass detail and grain are sized by it
    const rt = r.getRenderTarget(), ph = rt ? rt.height : r.getDrawingBufferSize(new THREE.Vector2()).y;
    u.pxs.value = 2 * u.eye.value.length() / (camera.projectionMatrix.elements[5] * ph); u.nt.value = this.liquid.time;
    const key = this.token + camera.uuid + camera.matrixWorld.elements.join() + camera.projectionMatrix.elements.join();
    if (key !== this.seen && u.mode.value === 0) {
      this.seen = key; this.captures++;
      const d = r.getDrawingBufferSize(new THREE.Vector2()), w = d.x >> 1, h = d.y >> 1; if (this.back.width !== w || this.back.height !== h) this.back.setSize(w, h);
      const old = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; m.visible = false; r.shadowMap.autoUpdate = false;
      const mirrors = []; scene.traverseVisible(o => { if (o.isReflector) { mirrors.push([o, o.onBeforeRender]); o.onBeforeRender = () => {} } });   /* this frame's reflection is already drawn */ r.autoClear = true;
      r.setRenderTarget(this.back); r.state.buffers.depth.setMask(true); r.render(scene, camera); mirrors.forEach(([o, f]) => { o.onBeforeRender = f }); r.setRenderTarget(old); m.visible = true; r.autoClear = ac; r.shadowMap.autoUpdate = sh;
    }
    this.mat.uniformsNeedUpdate = true;
  }

  dispose() {
    this.disposed = true; this.back?.dispose(); this.mat?.dispose();
    this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose() } });
  }

  setEnvMap() {}   // Look 26 carries its own calibrated studio reflections; the gallery's map is not used

  // spin: the slow turntable rotation is only wanted once a visitor is actually inside the
  // gallery looking at the logo up close — on the landing page it read as the logo
  // "wandering" out of its own starting frame, distracting from the internal liquid motion
  // itself (which keeps running either way: that's this.steps(k), independent of rotation).
  // Second param kept as `elapsed` for signature parity with logo.js's update() (scene.js
  // calls whichever logo is active the same way) even though this class doesn't use it.
  update(dt, elapsed, spin = true) {
    this.token++; const L = this.liquid;
    this.debt = Math.min(this.debt + dt * 60 * L.par.speed, L.par.speed * 2); const k = Math.floor(this.debt); this.debt -= k;
    if (k) this.steps(k);
    if (spin) this.group.rotation.y += dt * THREE.MathUtils.degToRad(4);
  }

  steps(k) { this.liquid.step(k); this.stepsRun += k; this.token++; this.renderer.properties.get(this.mat.uniforms.Q.value).__webglTexture = this.liquid.shownTexture(); this.renderer.resetState() }
  restart() { this.liquid.reset(); this.token++; this.renderer.properties.get(this.mat.uniforms.Q.value).__webglTexture = this.liquid.shownTexture(); this.renderer.resetState() }
}
