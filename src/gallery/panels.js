import * as THREE from 'three';
import { pick } from '../ui/language.js';
import { disposeObject3D } from './utils.js';

const PANEL_HEIGHT = 2.6;
const PANEL_DEPTH = 0.12;
const NARROW_WIDTH = 1.4;
const MARGIN = 0.1;

export function widthForPanel(panel) {
  if (panel.width !== 'wide') return NARROW_WIDTH;
  const n = panel.works.length;
  return THREE.MathUtils.clamp(2.6 + (n - 2) * 0.25, 2.6, 3.4);
}

let cachedEdgeTexture = null;
function edgeGlowTexture() {
  if (cachedEdgeTexture) return cachedEdgeTexture;
  const w = 256, h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  // A hint of warmth, not a cold blue-white nor a yellow/orange cast — a near-neutral
  // warm white sits between the two complaints from review.
  const warm = '255,250,244';
  const bottom = ctx.createLinearGradient(0, h, 0, h * 0.32);
  bottom.addColorStop(0, `rgba(${warm},0.95)`);
  bottom.addColorStop(1, `rgba(${warm},0)`);
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 0, w, h);
  const sideW = w * 0.2;
  const left = ctx.createLinearGradient(0, 0, sideW, 0);
  left.addColorStop(0, `rgba(${warm},0.65)`);
  left.addColorStop(1, `rgba(${warm},0)`);
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, sideW, h);
  const right = ctx.createLinearGradient(w, 0, w - sideW, 0);
  right.addColorStop(0, `rgba(${warm},0.65)`);
  right.addColorStop(1, `rgba(${warm},0)`);
  ctx.fillStyle = right;
  ctx.fillRect(w - sideW, 0, sideW, h);
  cachedEdgeTexture = new THREE.CanvasTexture(canvas);
  cachedEdgeTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedEdgeTexture;
}

// A soft warm decal on the floor reads as a light pool without paying for a real
// dynamic light per panel (63 of them would be far too costly for 60fps).
function buildLightPool(radius) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,244,225,0.35)');
  g.addColorStop(0.6, 'rgba(255,235,205,0.1)');
  g.addColorStop(1, 'rgba(255,235,205,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.35,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  return mesh;
}

// The work's title, printed directly on the glass in black — no plaque, no domain/year,
// just the name, legible against the glowing frosted body behind it.
function buildTitleTexture(text, pxW, pxH) {
  const canvas = document.createElement('canvas');
  canvas.width = pxW; canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, pxW, pxH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0c0c0e';

  const maxTextWidth = pxW * 0.86;
  let fontSize = Math.round(pxW * 0.1);
  ctx.font = `600 ${fontSize}px PlexLatin, PlexArabic, sans-serif`;
  while (ctx.measureText(text).width > maxTextWidth && fontSize > pxW * 0.045) {
    fontSize -= 2;
    ctx.font = `600 ${fontSize}px PlexLatin, PlexArabic, sans-serif`;
  }
  ctx.fillText(text, pxW / 2, pxH / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildTitlePlane(panel, w, h) {
  const tex = buildTitleTexture(pick(panel.title), 1024, Math.max(160, Math.round(1024 * (h / w))));
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

export function buildPanel(panel) {
  const width = widthForPanel(panel);
  const group = new THREE.Group();
  group.name = `panel-${panel.id}`;

  // Glass reaches the floor — no leg posts, no gap underneath.
  const bodyGeo = new THREE.BoxGeometry(width, PANEL_HEIGHT, PANEL_DEPTH);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef2f6,
    transmission: 0.6,
    roughness: 0.55,
    thickness: 0.1,
    ior: 1.45,
    emissive: 0xfffaf3,
    emissiveIntensity: 1.2,
    emissiveMap: edgeGlowTexture(),
    transparent: true,
    opacity: 0.92,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = PANEL_HEIGHT / 2;
  group.add(body);

  group.add(buildLightPool(Math.max(1.0, width * 0.5)));

  const titleH = Math.min(0.6, PANEL_HEIGHT * 0.22);
  const titleW = width - MARGIN * 2;
  const titleY = PANEL_HEIGHT * 0.5;

  const current = {
    front: buildTitlePlane(panel, titleW, titleH),
    back: buildTitlePlane(panel, titleW, titleH),
  };
  current.front.position.set(0, titleY, PANEL_DEPTH / 2 + 0.004);
  current.back.rotation.y = Math.PI;
  current.back.position.set(0, titleY, -(PANEL_DEPTH / 2 + 0.004));
  group.add(current.front, current.back);

  group.userData.panel = panel;
  group.userData.width = width;
  group.userData.refreshArt = () => {
    group.remove(current.front, current.back);
    disposeObject3D(current.front);
    disposeObject3D(current.back);
    current.front = buildTitlePlane(panel, titleW, titleH);
    current.front.position.set(0, titleY, PANEL_DEPTH / 2 + 0.004);
    current.back = buildTitlePlane(panel, titleW, titleH);
    current.back.rotation.y = Math.PI;
    current.back.position.set(0, titleY, -(PANEL_DEPTH / 2 + 0.004));
    group.add(current.front, current.back);
  };

  return group;
}