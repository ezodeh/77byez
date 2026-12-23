import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TARGET_HEIGHT = 2.2;

function centerAndScale(geometry, targetHeight, depthScale = 1) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);
  geometry.translate(-center.x, -center.y, -center.z);
  const scale = targetHeight / (size.y || 1);
  geometry.scale(scale, scale, scale);
  // Applied after the uniform scale (around the same now-centered origin), so this only
  // thins the model along its extrusion axis without disturbing the height-based sizing
  // every other proportion is derived from.
  if (depthScale !== 1) geometry.scale(1, 1, depthScale);
  return geometry;
}

// Builds an outer "shell" geometry by pushing every vertex outward along its own vertex
// normal by a fixed distance. A previous attempt at "chrome inside a glass shell" instead
// scaled a cloned mesh uniformly from a single shared center — on a shape this complex and
// concave (nothing like a sphere), the distance from that one center varies wildly across
// the surface, so different parts of the shell ended up sitting at wildly different
// distances from the core: sunk into it in some spots, floating visibly clear of it in
// others. Offsetting per-vertex along the surface's own local normal instead keeps the
// gap between shell and core the same size everywhere, regardless of how the shape
// curves, which is what a real glass casing around an object would actually look like.
function buildShellGeometry(sourceGeometry, offset) {
  const shell = sourceGeometry.clone();
  if (!shell.attributes.normal) shell.computeVertexNormals();
  const pos = shell.attributes.position;
  const norm = shell.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * offset,
      pos.getY(i) + norm.getY(i) * offset,
      pos.getZ(i) + norm.getZ(i) * offset,
    );
  }
  pos.needsUpdate = true;
  shell.computeBoundingBox();
  shell.computeBoundingSphere();
  return shell;
}

// Injects a slowly animated spectral hue flow (cyan -> green -> yellow -> orange -> magenta -> violet)
// into the material's diffuse color, mapped along the mesh's local geometry, ahead of PBR lighting.
// On a metallic surface, diffuseColor mostly tints reflections rather than reading as true color —
// emissiveStrength adds the same hue directly to the output (lighting-independent), which is what
// actually makes it read as saturated, liquid-looking colored light instead of a tinted highlight.
//
// v2 mixed the hue in at a flat, uniform strength everywhere on the surface, so the color read as
// a solid coat covering the whole shape rather than light moving within it. A 3D value-noise mask
// (drifting slowly over time, same as the hue phase) now gates how much color shows at each point —
// bright where the noise peaks (a patch of liquid/smoke-like light), fading back to the material's
// own clearcoat-metal look everywhere else, so the glass reads as containing the light rather than
// being uniformly filled by it.
function attachHueFlow(material, uniforms, emissiveStrength = 0) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vHuePos;\nvarying vec3 vHueNormal;\nvarying vec3 vHueViewDir;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHuePos = transformed;
        vHueNormal = normalize(normalMatrix * normal);
        vec4 vHueMvPos = modelViewMatrix * vec4(transformed, 1.0);
        vHueViewDir = normalize(-vHueMvPos.xyz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHuePos;
        varying vec3 vHueNormal;
        varying vec3 vHueViewDir;
        uniform float uTime;
        vec3 hue2rgb(float h) {
          vec3 p = abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0);
          return clamp(p - 1.0, 0.0, 1.0);
        }
        float hueflowHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float hueflowNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hueflowHash(i + vec3(0.0,0.0,0.0)), hueflowHash(i + vec3(1.0,0.0,0.0)), f.x),
                mix(hueflowHash(i + vec3(0.0,1.0,0.0)), hueflowHash(i + vec3(1.0,1.0,0.0)), f.x), f.y),
            mix(mix(hueflowHash(i + vec3(0.0,0.0,1.0)), hueflowHash(i + vec3(1.0,0.0,1.0)), f.x),
                mix(hueflowHash(i + vec3(0.0,1.0,1.0)), hueflowHash(i + vec3(1.0,1.0,1.0)), f.x), f.y),
            f.z);
        }
        // Two octaves of drifting noise, each sampled along its own independent drift
        // vector, read as a slow-moving fluid rather than a static speckle field: the
        // coarse octave gives big pooling blobs, the finer offset one breaks their edges
        // up like a liquid surface instead of a perfectly smooth blob.
        float hueflowFbm(vec3 p, float t) {
          float base = hueflowNoise(p * 1.1 + vec3(t * 0.05, t * 0.21, -t * 0.04));
          float detail = hueflowNoise(p * 2.6 + vec3(-t * 0.09, t * 0.13, t * 0.07) + 11.0);
          return base * 0.68 + detail * 0.32;
        }
        // Grazing angles read as the chrome/clearcoat surface itself (what a real vessel's
        // skin looks like end-on); face-on, the skin reads thinner and the moving light
        // inside takes over instead — that angle dependency is what sells "glowing liquid
        // inside a body" rather than "color painted on top of a surface".
        float hueflowFresnel(vec3 n, vec3 v, float power) {
          return pow(1.0 - clamp(dot(normalize(n), normalize(v)), 0.0, 1.0), power);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float hue = fract(vHuePos.y * 0.5 + vHuePos.x * 0.18 + uTime * 0.05);
          vec3 spectral = hue2rgb(hue);
          float liquid = hueflowFbm(vHuePos * 1.4, uTime);
          float shimmer = smoothstep(0.15, 0.75, liquid);
          float mask = mix(0.74, 1.0, shimmer);
          float reveal = mix(1.0, 0.78, hueflowFresnel(vHueNormal, vHueViewDir, 1.6));
          diffuseColor.rgb = mix(diffuseColor.rgb, spectral, mask * reveal);
        }`,
      );
    if (emissiveStrength > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float hue = fract(vHuePos.y * 0.5 + vHuePos.x * 0.18 + uTime * 0.05);
          vec3 spectral = hue2rgb(hue);
          float liquid = hueflowFbm(vHuePos * 1.4, uTime);
          float shimmer = smoothstep(0.15, 0.75, liquid);
          float mask = mix(0.74, 1.0, shimmer);
          float reveal = mix(1.0, 0.78, hueflowFresnel(vHueNormal, vHueViewDir, 1.6));
          totalEmissiveRadiance += spectral * mask * reveal * ${emissiveStrength.toFixed(3)};
        }`,
      );
    }
    material.userData.shader = shader;
  };
  material.customProgramCacheKey = () => `logo-hue-flow-v4-liquid-${emissiveStrength}`;
}

// Glass with an iridescent sheen, not solid chrome. `transmission` was the physically
// "correct" way to do this and is still set to 0 deliberately — verified directly (a bare
// MeshPhysicalMaterial with transmission:1 and nothing else, rendered through this app's
// actual EffectComposer pipeline) that it renders fully opaque here regardless of value,
// so it wasn't contributing anything and the "still looks like chrome" report was real,
// not just a strong-reflection illusion. Plain alpha transparency (transparent+opacity)
// is what actually renders as see-through in this pipeline — confirmed the same way,
// with the panels/lecterns behind the logo visible through it once envMapIntensity and
// clearcoat came down enough to stop the reflection from reading as a solid bright
// surface. Iridescence is untouched at full strength — that's the sheen quality that was
// already right and isn't the reason it read as chrome.
//
// A separate "glass shell" mesh wrapping this core (the chrome/iridescent surface) is
// built below via buildShellGeometry/buildShellMaterial — a uniformly-scaled version of
// that idea was tried and abandoned earlier for reading as a rendering glitch rather than
// glass (see buildShellGeometry's comment for why); the per-vertex normal offset there is
// a different technique that doesn't have that problem.
function buildMaterial(uniforms, envMap) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xf2f2f2,
    // Pushed back toward vivid chrome (high metalness/clearcoat/env response) now that the
    // outer shell (buildShellMaterial, below) independently carries the "glass" read — the
    // core no longer has to compromise its own reflectivity to sell that, and doing so was
    // what made it go flat/gray in unlit areas.
    metalness: 0.75,
    roughness: 0.07,
    transparent: true,
    opacity: 0.65,
    depthWrite: true,
    clearcoat: 1,
    clearcoatRoughness: 0.015,
    iridescence: 1,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [180, 500],
    emissive: 0x000000,
    envMap: envMap || null,
    envMapIntensity: 1.8,
  });
  attachHueFlow(material, uniforms, 1.3);
  return material;
}

// The outer casing: clear enough that the chrome/iridescent core underneath reads as the
// dominant color and shape, but present enough (rim reflection, a little body tint) to
// read as an actual glass boundary around it rather than an invisible envelope. No hue-flow
// shader here — the moving color belongs to the core; the shell is just what's containing it.
function buildShellMaterial(envMap) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xeaf4ff,
    metalness: 0,
    roughness: 0.08,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    // FrontSide, not double — this is viewed from outside an enclosing shell, and
    // rendering its inner (far-side) faces too risks them drawing over the near faces
    // depending on triangle order, since neither writes depth to test against the other.
    side: THREE.FrontSide,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMap: envMap || null,
    envMapIntensity: 1.0,
  });
}

function buildPedestal() {
  const geo = new THREE.CylinderGeometry(0.9, 1.02, 0.35, 56);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.4, metalness: 0.25 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.175;
  return mesh;
}

function buildRainbowPool() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.4)');
  grad.addColorStop(0.22, 'rgba(120,220,255,0.26)');
  grad.addColorStop(0.46, 'rgba(150,255,180,0.16)');
  grad.addColorStop(0.68, 'rgba(255,210,110,0.1)');
  grad.addColorStop(0.86, 'rgba(230,120,255,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  const geo = new THREE.CircleGeometry(5, 64);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.4,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  mesh.renderOrder = 1;
  return mesh;
}

function loadPlaceholderGeometry() {
  return new Promise((resolve, reject) => {
    const loader = new FontLoader();
    loader.load(
      '/fonts/logo-font.typeface.json',
      (font) => {
        const geo = new TextGeometry('77', {
          font,
          size: 1.6,
          depth: 0.28,
          curveSegments: 12,
          bevelEnabled: true,
          bevelThickness: 0.045,
          bevelSize: 0.03,
          bevelSegments: 5,
        });
        resolve(centerAndScale(geo, TARGET_HEIGHT));
      },
      undefined,
      reject,
    );
  });
}

function loadObjGeometry(url) {
  return new Promise((resolve, reject) => {
    new OBJLoader().load(
      url,
      (obj) => {
        // OBJs commonly split into several groups (e.g. one per glyph) — merge every
        // mesh found into one geometry so the whole model renders, not just the first part.
        const geometries = [];
        obj.traverse((child) => {
          if (child.isMesh) geometries.push(child.geometry.index ? child.geometry.toNonIndexed() : child.geometry);
        });
        if (!geometries.length) { reject(new Error('OBJ has no mesh geometry')); return; }
        const merged = geometries.length > 1 ? mergeGeometries(geometries, false) : geometries[0].clone();
        if (!merged) { reject(new Error('Failed to merge OBJ geometries')); return; }
        // The supplied model reads noticeably thicker/heavier than the reference once lit —
        // compressing its own extrusion axis (not the height/width the rest of the scene is
        // proportioned against) brings it closer without needing a different source file.
        resolve(centerAndScale(merged, TARGET_HEIGHT, 0.6));
      },
      undefined,
      reject,
    );
  });
}

function loadSvgGeometry(url) {
  return new Promise((resolve, reject) => {
    new SVGLoader().load(
      url,
      (data) => {
        const geometries = [];
        data.paths.forEach((path) => {
          const shapes = SVGLoader.createShapes(path);
          shapes.forEach((shape) => {
            geometries.push(new THREE.ExtrudeGeometry(shape, { depth: 20, bevelEnabled: true, bevelThickness: 4, bevelSize: 3, bevelSegments: 3 }));
          });
        });
        if (!geometries.length) { reject(new Error('SVG has no paths')); return; }
        // Pick the path with the most geometry as a pragmatic default — owner-supplied
        // brand SVGs are typically a single compound path.
        let merged = geometries[0];
        if (geometries.length > 1) {
          let maxCount = 0;
          geometries.forEach((g) => {
            const count = g.attributes.position.count;
            if (count > maxCount) { maxCount = count; merged = g; }
          });
        }
        resolve(centerAndScale(merged, TARGET_HEIGHT));
      },
      undefined,
      reject,
    );
  });
}

export class Logo {
  constructor(renderer, { type = 'placeholder', url = '' } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'logo-centerpiece';
    this.uniforms = { uTime: { value: 0 } };
    this.mesh = null;
    this.renderer = renderer;
    this.ready = this._build(type, url);
  }

  async _build(type, url) {
    this.group.add(buildPedestal());
    this.group.add(buildRainbowPool());

    let geometry;
    try {
      if (type === 'obj' && url) geometry = await loadObjGeometry(url);
      else if (type === 'svg' && url) geometry = await loadSvgGeometry(url);
      else geometry = await loadPlaceholderGeometry();
    } catch (err) {
      console.warn('[logo] falling back to placeholder geometry:', err);
      try {
        geometry = await loadPlaceholderGeometry();
      } catch {
        geometry = new THREE.BoxGeometry(1.1, TARGET_HEIGHT, 0.25);
      }
    }

    const material = buildMaterial(this.uniforms, this._envMap);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.y = 0.35 + TARGET_HEIGHT / 2;
    this.group.add(this.mesh);

    // Shell offset is small relative to the ~2.2m model — enough to clear the core
    // everywhere (verified by rendering it) without reading as a separate floating object.
    const shellGeometry = buildShellGeometry(geometry, 0.045);
    this.shellMesh = new THREE.Mesh(shellGeometry, buildShellMaterial(this._envMap));
    this.shellMesh.position.copy(this.mesh.position);
    this.group.add(this.shellMesh);
  }

  setEnvMap(envMap) {
    this._envMap = envMap;
    if (this.mesh) {
      this.mesh.material.envMap = envMap;
      this.mesh.material.needsUpdate = true;
    }
    if (this.shellMesh) {
      this.shellMesh.material.envMap = envMap;
      this.shellMesh.material.needsUpdate = true;
    }
  }

  update(dt, elapsed) {
    this.uniforms.uTime.value = elapsed;
    this.group.rotation.y += dt * THREE.MathUtils.degToRad(4);
  }
}
