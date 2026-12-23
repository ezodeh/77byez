import * as THREE from 'three';

// A hand-authored equirectangular "studio" environment, built the same way a real product
// photographer lights a chrome/glass subject: one dominant warm softbox, a dimmer cool
// fill on the opposite side, and a low rim strip behind — rather than relying on the
// actual 3D gallery around the logo (flat gray panels, mostly empty air) for its
// reflections. A mirror-smooth material only ever shows what's in its environment, and a
// gallery interior has nothing bright or shaped enough in it to read as a proper catch-
// light; a studio HDRI is built specifically to have that. The graduated (never flat)
// background matters as much as the lights themselves — a perfectly flat backdrop
// reflects as a perfectly flat color with no sense of form at all.
function buildEquirectTexture() {
  const w = 1600, h = 800;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  // A real reference like this one reads as vividly lit almost everywhere you look at it —
  // there is barely any true black side to it. A single band against an otherwise dark
  // background (the previous version here) only lit the logo from one direction, leaving
  // most of its surface to fall into near-black shadow instead. The fix is coverage: a
  // rainbow filling most of the sphere, not a bright strip in an otherwise empty one.
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, '#15131c');
  vGrad.addColorStop(0.5, '#262035');
  vGrad.addColorStop(1, '#0d0b12');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Two full-width rainbow bands, offset in hue and placed to cover most of the vertical
  // range above the "floor" direction — between them, almost any reflection angle lands on
  // vivid color instead of the plain background.
  function rainbowBand(y0, y1, stops, alpha) {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    stops.forEach(([pos, color]) => grad.addColorStop(pos, color));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, w, y1 - y0);
    ctx.restore();
  }
  rainbowBand(h * 0.04, h * 0.42, [
    [0, '#ff3b30'], [0.17, '#ff9500'], [0.34, '#ffd60a'], [0.5, '#34c759'],
    [0.67, '#00c7be'], [0.84, '#5e5ce6'], [1, '#ff2d92'],
  ], 0.95);
  rainbowBand(h * 0.46, h * 0.78, [
    [0, '#5e5ce6'], [0.17, '#ff2d92'], [0.34, '#ff3b30'], [0.5, '#ff9500'],
    [0.67, '#ffd60a'], [0.84, '#34c759'], [1, '#00c7be'],
  ], 0.75);

  // White-hot core streaks — real dispersion is whitest at its brightest point, with color
  // fringing around it, not uniform rainbow with no highlight at all.
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 45;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(0, h * 0.2, w, h * 0.05);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(0, h * 0.58, w, h * 0.035);
  ctx.restore();

  // Faint ceiling-grid lines, like a studio softbox array — breaks the bands up with subtle
  // structure instead of one smooth uninterrupted gradient.
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const y = h * 0.04 + i * (h * 0.075);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStudioEnvMap(renderer) {
  const equirect = buildEquirectTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromEquirectangular(equirect).texture;
  pmrem.dispose();
  equirect.dispose();
  return envMap;
}
