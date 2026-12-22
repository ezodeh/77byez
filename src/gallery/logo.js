import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TARGET_HEIGHT = 2.2;

function centerAndScale(geometry, targetHeight) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);
  geometry.translate(-center.x, -center.y, -center.z);
  const scale = targetHeight / (size.y || 1);
  geometry.scale(scale, scale, scale);
  return geometry;
}

// Injects a slowly animated spectral hue flow (cyan -> green -> yellow -> orange -> magenta -> violet)
// into the material's diffuse color, mapped along the mesh's local geometry, ahead of PBR lighting.
function attachHueFlow(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHuePos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHuePos = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHuePos;
        uniform float uTime;
        vec3 hue2rgb(float h) {
          vec3 p = abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0);
          return clamp(p - 1.0, 0.0, 1.0);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float hue = fract(vHuePos.y * 0.5 + vHuePos.x * 0.18 + uTime * 0.035);
          vec3 spectral = hue2rgb(hue);
          diffuseColor.rgb = mix(diffuseColor.rgb, spectral, 0.8);
        }`,
      );
    material.userData.shader = shader;
  };
  material.customProgramCacheKey = () => 'logo-hue-flow-v1';
}

// Glossy chrome, not glass: high metalness + low roughness reads as polished metal with
// an iridescent rainbow coating (per the reference photo), not a translucent object.
function buildMaterial(uniforms, envMap) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xf2f2f2,
    metalness: 0.88,
    roughness: 0.08,
    clearcoat: 0.6,
    clearcoatRoughness: 0.05,
    iridescence: 1,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [180, 500],
    envMap: envMap || null,
    envMapIntensity: 1.25,
  });
  attachHueFlow(material, uniforms);
  return material;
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
        resolve(centerAndScale(merged, TARGET_HEIGHT));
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
  }

  setEnvMap(envMap) {
    this._envMap = envMap;
    if (this.mesh) {
      this.mesh.material.envMap = envMap;
      this.mesh.material.needsUpdate = true;
    }
  }

  update(dt, elapsed) {
    this.uniforms.uTime.value = elapsed;
    this.group.rotation.y += dt * THREE.MathUtils.degToRad(4);
  }
}