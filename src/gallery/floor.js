import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

// A bit larger than the panel layout strictly needs (layoutMath.js RX/RZ = 34×25) so the
// movement boundary (boundary.js, scaled out from that same RX/RZ to stay clear of the
// outermost row) has real floor to stand on rather than running right up to this plane's
// own edge.
const HALL_W = 84;
const HALL_D = 62;

function buildSpeckleTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = Math.random() * 1.1 + 0.15;
    const shade = 60 + Math.random() * 100;
    ctx.fillStyle = `rgba(${shade + 20},${shade + 20},${shade + 28},${(Math.random() * 0.5 + 0.15).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildEdgeFadeTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

// Under-sampling the reflection render target and letting linear filtering upscale it
// is a cheap way to turn a crisp mirror into a soft, hazy one instead — no blur pass needed.
// Lowered from 0.4: the crisper version read as too sharp/literal a mirror once it was
// actually showing the logo and panels, rather than a soft ambient gleam on the floor.
const REFLECTION_HAZE_SCALE = 0.22;

export function createFloor(tier = {}, { extraLayers = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'floor';

  const scale = (tier.reflectorScale ?? 1) * REFLECTION_HAZE_SCALE;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const geometry = new THREE.PlaneGeometry(HALL_W, HALL_D);

  let floorSurface;
  if (tier.reflection !== false) {
    const reflector = new Reflector(geometry, {
      // Reflector blends the reflected scene against this color with an Overlay blend
      // (see its shader), whose neutral point is mid-grey — well below that, like the old
      // 0x0c0d12 (barely 5% brightness), it crushes anything short of a near-maximum-
      // brightness highlight toward black. That's why only the stars (tiny, pure-white
      // points) were ever visibly reflecting: the panels and logo are plenty bright
      // on-screen but not bright ENOUGH, as RGB values, to survive that math. A lighter
      // (but still dark/moody) tint lets mid-brightness content like the panels actually
      // show up instead of only the most extreme highlights. Pulled back down from
      // 0x30343d, which — now that the logo/panels are actually visible in it — read as
      // too strong and literal a mirror for a floor that's meant to gleam, not duplicate
      // the scene above it.
      color: 0x1c1e25,
      textureWidth: Math.max(256, Math.round(window.innerWidth * scale * dpr)),
      textureHeight: Math.max(256, Math.round(window.innerHeight * scale * dpr)),
      clipBias: 0.003,
    });
    // The reflector renders with its own internal camera (a plain THREE.PerspectiveCamera,
    // default layer 0 only), not the one the visitor actually looks through — so a mesh
    // that's deliberately on a non-default layer (the logo, kept off layer 0 so it can be
    // excluded/included separately from bloom — see LOGO_LAYER in liquidLogo.js) was
    // invisible to it regardless of how bright or how close it was.
    extraLayers.forEach((layer) => reflector.camera.layers.enable(layer));
    floorSurface = reflector;
  } else {
    // LOW tier: flat dark plane, no real-time reflection cost
    floorSurface = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x0c0d12, fog: true }));
  }
  floorSurface.rotation.x = -Math.PI / 2;
  floorSurface.position.y = 0;
  group.add(floorSurface);

  const speckle = new THREE.Mesh(
    geometry.clone(),
    new THREE.MeshBasicMaterial({
      map: buildSpeckleTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      fog: false,
    }),
  );
  speckle.rotation.x = -Math.PI / 2;
  speckle.position.y = 0.008;
  speckle.renderOrder = 1;
  group.add(speckle);

  const edge = new THREE.Mesh(
    new THREE.PlaneGeometry(HALL_W * 1.5, HALL_D * 1.6),
    new THREE.MeshBasicMaterial({
      map: buildEdgeFadeTexture(),
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.01;
  edge.renderOrder = 2;
  group.add(edge);

  return { group, bounds: { w: HALL_W, d: HALL_D } };
}
