import * as THREE from 'three';

const POST_HEIGHT = 0.75;
const TOP_TILT_DEG = 30;
const TOP_DEPTH = 0.46;

// No per-work field distinguishes "this is a book/booklet" from other content types, so
// this leans on the domain that already carries that meaning closest: print-editorial
// (reports, booklets) reads as a physical document; everything else gets a blank page
// waiting for the description text.
function isBookLike(panel) {
  return panel.domain === 'print-editorial';
}

function buildGlowStrip() {
  const w = 128, h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(120,200,255,0)');
  g.addColorStop(0.5, 'rgba(170,215,255,0.95)');
  g.addColorStop(1, 'rgba(120,200,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return new THREE.CanvasTexture(canvas);
}

let cachedGlowTex = null;

// Blank page: a lit rectangle on the lectern's angled top, standing in for the work's
// description text until it's filled in via the admin.
function buildPageTop(bodyMat) {
  const group = new THREE.Group();
  const page = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.012, TOP_DEPTH * 0.82),
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6, metalness: 0, emissive: 0x554a35, emissiveIntensity: 0.4 }),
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

// The lectern — never the panel — is the interactive target (see controls.js raycast).
export function buildLectern(panel) {
  const group = new THREE.Group();
  group.name = `lectern-${panel.id}`;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x14141a, roughness: 0.5, metalness: 0.35, emissive: 0x2a2a38, emissiveIntensity: 0.5,
  });

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, POST_HEIGHT, 0.3), bodyMat);
  post.position.y = POST_HEIGHT / 2;
  group.add(post);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, TOP_DEPTH), bodyMat);
  top.position.y = POST_HEIGHT + 0.02;
  top.rotation.x = THREE.MathUtils.degToRad(TOP_TILT_DEG);
  group.add(top);

  const topContent = isBookLike(panel) ? buildBookTop(bodyMat) : buildPageTop(bodyMat);
  topContent.position.copy(top.position);
  topContent.rotation.copy(top.rotation);
  group.add(topContent);

  group.userData.isLectern = true;
  group.userData.panel = panel;
  group.userData.setHighlighted = (on) => {
    topContent.userData.glowMat.opacity = on ? 1 : 0.85;
    topContent.scale.setScalar(on ? 1.12 : 1);
  };

  return group;
}