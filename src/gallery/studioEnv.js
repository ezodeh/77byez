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

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, '#040406');
  vGrad.addColorStop(0.4, '#0a0c12');
  vGrad.addColorStop(0.5, '#171a22');
  vGrad.addColorStop(0.6, '#0a0c12');
  vGrad.addColorStop(1, '#020203');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  function softRect(cx, cy, rw, rh, feather, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = feather;
    ctx.fillStyle = color;
    ctx.fillRect(cx - rw / 2, cy - rh / 2, rw, rh);
    ctx.restore();
  }

  // The rainbow on a chrome/glass subject in a real render like the reference comes from
  // the material *reflecting* something that is itself a rainbow gradient (a lit prism
  // strip, a gradient gel on a softbox) — not from painting rainbow onto the subject's own
  // surface. A mirror-like material just shows whatever is in front of it; put the rainbow
  // in the environment instead and a plain chrome material reproduces the reference's look
  // on its own, including the dark-material-between-highlights read a position-based color
  // override can't get right.
  const rainbowGrad = ctx.createLinearGradient(w * 0.05, 0, w, 0);
  rainbowGrad.addColorStop(0, '#ff3b30');
  rainbowGrad.addColorStop(0.17, '#ff9500');
  rainbowGrad.addColorStop(0.34, '#ffd60a');
  rainbowGrad.addColorStop(0.5, '#34c759');
  rainbowGrad.addColorStop(0.67, '#00c7be');
  rainbowGrad.addColorStop(0.84, '#5e5ce6');
  rainbowGrad.addColorStop(1, '#ff2d92');
  ctx.save();
  ctx.shadowColor = 'rgba(255,255,255,0.9)';
  ctx.shadowBlur = 65;
  ctx.fillStyle = rainbowGrad;
  // Wide enough to wrap most of the dome, so the logo catches it from most angles as it
  // slowly rotates rather than only when turned to one specific side.
  ctx.fillRect(0, h * 0.1, w, h * 0.24);
  ctx.restore();
  // White-hot core running through the middle of the band — real dispersion is whitest at
  // its center, with color only fringing at the edges, not uniform rainbow throughout.
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 35;
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(0, h * 0.16, w, h * 0.065);
  ctx.restore();

  // Fill — opposite side, cooler and dimmer, so the two strokes of the logo (which face
  // slightly different directions) each pick up a distinct catch-light instead of sharing one.
  softRect(w * 0.16, h * 0.34, w * 0.18, h * 0.13, 75, '#d7e6ff', 0.55);

  // Low rim/back strip.
  softRect(w * 0.5, h * 0.64, w * 0.55, h * 0.025, 35, '#ffffff', 0.3);

  // Faint ceiling-grid lines over the key light's half of the dome, like a studio softbox
  // array — breaks the highlight streak up with subtle banding instead of one smooth blob.
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    const y = h * 0.08 + i * (h * 0.075);
    ctx.beginPath();
    ctx.moveTo(w * 0.38, y);
    ctx.lineTo(w * 0.98, y);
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
