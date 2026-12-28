import * as THREE from 'three';
import { pick } from '../ui/language.js';
import { buildImagePlane } from './utils.js';
import { TOP_W, TOP_DEPTH, TOP_D, drawLecternText, refreshTextureOnFontReady } from '../data/canvasText.js';
import { buildLecternMetalMaterial, buildLecternPageSurfaceMaterial, buildLecternFloorTie } from './panelMaterialExperiments.js';

// PREVIEW BRANCH ONLY (claude/c52-full-preview) — see the matching note in panels.js.
const POST_EMISSIVE_BOOST = 1.1;
const LECTERN_PAGE_INTENSITY = 0.6; // Ez: independent, lower than the panel's own

const POST_HEIGHT = 0.75;
const TOP_TILT_DEG = 30;

// No per-work field distinguishes "this is a book/booklet" from other content types, so
// this leans on the domain that already carries that meaning closest: print-editorial
// (reports, booklets) reads as a physical document; everything else gets a blank page
// waiting for the description text.
function isBookLike(panel) {
  return panel.domain === 'print-editorial';
}

// PREVIEW: Ez's complaint that "the surface still shows blue" is very likely this strip —
// retinted from a cyan/blue gradient to a warm neutral matching the page's own C5.2 tone,
// keeping its real function (setHighlighted toggles its opacity) intact.
function buildGlowStrip() {
  const w = 128, h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(244,241,234,0)');
  g.addColorStop(0.5, 'rgba(248,244,234,0.9)');
  g.addColorStop(1, 'rgba(244,241,234,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return new THREE.CanvasTexture(canvas);
}

let cachedGlowTex = null;

// Blank page: a lit rectangle on the lectern's angled top, standing in for the work's
// description text until it's filled in via the admin.
function buildPageTop(bodyMat, panelEnv) {
  const group = new THREE.Group();
  const pageMat = buildLecternPageSurfaceMaterial(LECTERN_PAGE_INTENSITY);
  if (panelEnv) pageMat.envMap = panelEnv;
  const page = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.012, TOP_DEPTH * 0.82),
    pageMat,
  );
  page.position.y = 0.035;
  group.add(page);

  if (!cachedGlowTex) cachedGlowTex = buildGlowStrip();
  const glowMat = new THREE.MeshBasicMaterial({
    map: cachedGlowTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.34, TOP_DEPTH * 0.7), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.042, -TOP_DEPTH * 0.06);
  group.add(glow);

  group.userData.glowMat = glowMat;
  return group;
}

// Closed book: a slightly raised block with a visible spine crease down the middle,
// for print/report/booklet works.
function buildBookTop(bodyMat) {
  const group = new THREE.Group();
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.45, metalness: 0.2 });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, TOP_DEPTH * 0.78), coverMat);
  cover.position.y = 0.045;
  group.add(cover);

  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.054, TOP_DEPTH * 0.78),
    new THREE.MeshStandardMaterial({ color: 0x100f14, roughness: 0.5, metalness: 0.15 }),
  );
  spine.position.y = 0.045;
  group.add(spine);

  if (!cachedGlowTex) cachedGlowTex = buildGlowStrip();
  const glowMat = new THREE.MeshBasicMaterial({
    map: cachedGlowTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, TOP_DEPTH * 0.55), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.072, -TOP_DEPTH * 0.06);
  group.add(glow);

  group.userData.glowMat = glowMat;
  return group;
}

// An admin-uploaded photo standing on the lectern in place of the book/page — for works
// where a real object photo reads better than either placeholder.
function buildImageTop(src) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(TOP_W, 0.012, TOP_D),
    new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.5, metalness: 0.15 }),
  );
  base.position.y = 0.035;
  group.add(base);

  const img = buildImagePlane(src, TOP_W * 0.94, TOP_D * 0.94);
  img.rotation.x = -Math.PI / 2;
  img.position.set(0, 0.043, 0);
  img.renderOrder = 1;
  group.add(img);

  if (!cachedGlowTex) cachedGlowTex = buildGlowStrip();
  const glowMat = new THREE.MeshBasicMaterial({
    map: cachedGlowTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, TOP_DEPTH * 0.5), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.036, -TOP_DEPTH * 0.32);
  group.add(glow);

  group.userData.glowMat = glowMat;
  return group;
}

function buildTextTexture(text, pxW, pxH, style) {
  const canvas = document.createElement('canvas');
  canvas.width = pxW; canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  const draw = () => drawLecternText(ctx, pxW, pxH, text, style);
  draw();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  refreshTextureOnFontReady(tex, draw);
  return tex;
}

// A custom caption typed in the admin, printed on the lectern's page in place of the
// blank placeholder — the same "page" surface as buildPageTop, but with real text.
// `style` (align/fontSize/weight) mirrors exactly what the admin's caption designer
// preview draws, via the shared drawLecternText — see src/data/canvasText.js.
function buildTextTop(text, style, panelEnv) {
  const group = new THREE.Group();
  const pageMat = buildLecternPageSurfaceMaterial(LECTERN_PAGE_INTENSITY);
  if (panelEnv) pageMat.envMap = panelEnv;
  const page = new THREE.Mesh(
    new THREE.BoxGeometry(TOP_W, 0.012, TOP_D),
    pageMat,
  );
  page.position.y = 0.035;
  group.add(page);

  const pxW = 512, pxH = Math.round(pxW * (TOP_D / TOP_W));
  const textMat = new THREE.MeshBasicMaterial({ map: buildTextTexture(text, pxW, pxH, style), transparent: true, depthWrite: false, fog: false });
  const textPlane = new THREE.Mesh(new THREE.PlaneGeometry(TOP_W * 0.94, TOP_D * 0.94), textMat);
  textPlane.rotation.x = -Math.PI / 2;
  textPlane.position.set(0, 0.043, 0);
  textPlane.renderOrder = 1;
  group.add(textPlane);

  if (!cachedGlowTex) cachedGlowTex = buildGlowStrip();
  const glowMat = new THREE.MeshBasicMaterial({
    map: cachedGlowTex, transparent: true, opacity: 0.6, depthWrite: false, fog: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, TOP_DEPTH * 0.5), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.036, -TOP_DEPTH * 0.32);
  group.add(glow);

  group.userData.glowMat = glowMat;
  group.userData.refreshText = (newText, newStyle) => {
    const oldTex = textMat.map;
    textMat.map = buildTextTexture(newText, pxW, pxH, newStyle);
    textMat.needsUpdate = true;
    oldTex?.dispose();
  };
  return group;
}

// The lectern — never the panel — is the interactive target (see controls.js raycast).
export function buildLectern(panel, panelEnv) {
  const group = new THREE.Group();
  group.name = `lectern-${panel.id}`;

  // PREVIEW: same satin-anodized material family as the panel frame, but split into two
  // instances — the post needs its own emissive boost to read as more than a black
  // silhouette (measured directly: zero-emissive averaged RGB (5.7,4,2.8) on real pixels),
  // while the top stays at zero emissive, matching its already-tested non-blown-out look.
  const postMat = buildLecternMetalMaterial('satinAnodized', POST_EMISSIVE_BOOST);
  const topMat = buildLecternMetalMaterial('satinAnodized', 0);
  if (panelEnv) { postMat.envMap = panelEnv; topMat.envMap = panelEnv; }

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, POST_HEIGHT, 0.3), postMat);
  post.position.y = POST_HEIGHT / 2;
  group.add(post);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, TOP_DEPTH), topMat);
  top.position.y = POST_HEIGHT + 0.02;
  top.rotation.x = THREE.MathUtils.degToRad(TOP_TILT_DEG);
  group.add(top);

  // An admin-set image or caption (per work) always wins over the plain domain-based
  // book/page placeholder — see admin's Media screen "Panel & lectern" card.
  const primaryWork = panel.works[0];
  let topContent;
  if (primaryWork.lecternImage) {
    topContent = buildImageTop(primaryWork.lecternImage);
  } else if (primaryWork.lecternText) {
    topContent = buildTextTop(pick(primaryWork.lecternText), primaryWork.lecternTextStyle, panelEnv);
  } else {
    topContent = isBookLike(panel) ? buildBookTop(postMat) : buildPageTop(postMat, panelEnv);
  }
  topContent.position.copy(top.position);
  topContent.rotation.copy(top.rotation);
  group.add(topContent);

  // Same real, non-billboard floor contact treatment as the panel (see
  // panelMaterialExperiments.js's buildPanelFloorSpill) — "illumination of nearby
  // lecterns" as a grounded decal at its own base, independent of the panel's own spill.
  group.add(buildLecternFloorTie(0.42));

  group.userData.isLectern = true;
  group.userData.panel = panel;
  group.userData.setHighlighted = (on) => {
    topContent.userData.glowMat.opacity = on ? 1 : 0.85;
    // The page/image content already fills ~90% of the tabletop's own width (which never
    // scales) — 1.12 pushed it past the tabletop's physical edge, reading as the glow
    // "spilling out of the frame" once bloom exaggerated the overhang. 1.05 stays inside it.
    topContent.scale.setScalar(on ? 1.05 : 1);
  };
  if (primaryWork.lecternText && !primaryWork.lecternImage) {
    group.userData.refreshArt = () => topContent.userData.refreshText(pick(primaryWork.lecternText), primaryWork.lecternTextStyle);
  }

  return group;
}
