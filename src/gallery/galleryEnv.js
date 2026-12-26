import * as THREE from 'three';

// General-purpose reflection environment for the gallery's own glass (display panels,
// the architectural dome) — distinct from studioEnv.js, which is a rainbow/chrome HDRI
// built specifically for the classic logo's signature look. Panels are meant to read as
// clean museum display glass sitting in a starry room, not as a chrome prism, so this one
// stays neutral: a dark, slightly graduated backdrop plus a few soft overhead spotlights,
// the way real track lighting shows up in gallery glass. Built the same way as the logo's
// studio HDRI (an authored equirectangular canvas baked through PMREMGenerator) because a
// mirror-ish material only ever shows what's actually in its environment — the previous
// generic RoomEnvironment (a few plain box walls) had nothing bright or shaped enough in
// it to read as a real catch-light, which is why only the logo (lit by its own dedicated
// shader) looked like glass while the panels stayed flat and dull by comparison.
function buildEquirectTexture() {
  const w = 1600, h = 800;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, '#0b0c10');
  vGrad.addColorStop(0.42, '#13161e');
  vGrad.addColorStop(0.5, '#1f232e');
  vGrad.addColorStop(0.58, '#13161e');
  vGrad.addColorStop(1, '#050507');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  function softSpot(cx, cy, r, feather, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = feather;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Three broad horizontal bands wrapping most of the width, at different elevations —
  // matched in *scale* to the studio HDRI's proven-visible rainbow band (a thin point
  // light, however bright, loses most of its contribution once PMREM convolves it for a
  // non-zero roughness; a wide band of similar angular size to that known-working
  // reference survives the same convolution and actually shows up as a highlight). Still
  // neutral white/cool, not themed/colored — meant to read as real ceiling-track lighting
  // wrapping the room, not a design accent like the logo's rainbow.
  function band(cy, bh, color, alpha, blur) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.fillRect(0, cy - bh / 2, w, bh);
    ctx.restore();
  }
  band(h * 0.12, h * 0.1, '#fff3e0', 0.8, 60);
  band(h * 0.12, h * 0.03, '#ffffff', 0.9, 30);
  band(h * 0.27, h * 0.08, '#e8f0ff', 0.55, 55);
  band(h * 0.40, h * 0.06, '#dfe6f2', 0.35, 45);

  // A handful of brighter point glints on top of the bands — small, sharp catch-lights
  // (actual fixture-sized highlights) rather than a perfectly uniform strip.
  const glints = [0.05, 0.22, 0.4, 0.58, 0.76, 0.93];
  glints.forEach((u, i) => softSpot(w * u, h * 0.12, w * 0.02, 22, '#ffffff', 1));

  // A dim, cool fill band low on the opposite hemisphere so a panel's back/underside
  // isn't pure black — real rooms always bounce a little light back up.
  softSpot(w * 0.5, h * 0.82, w * 0.4, 90, '#171d28', 0.55);

  // Faint horizon seam, like a soft room-edge — breaks up the gradient enough to read as
  // a space with form rather than a flat painted sphere.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.lineTo(w, h * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGalleryEnvMap(renderer) {
  const equirect = buildEquirectTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromEquirectangular(equirect).texture;
  pmrem.dispose();
  equirect.dispose();
  return envMap;
}
