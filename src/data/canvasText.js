// Shared canvas text-layout helpers used by both the 3D lectern (src/gallery/lecterns.js),
// the 3D panel's freeform text items (src/gallery/panels.js), and the admin's lectern
// caption designer (src/admin/lecternTextDesigner.js) — the admin's preview boxes render
// via these exact same routines, so a styling choice made there is pixel-faithful to what
// actually renders in the 3D scene, not just a visual approximation of it.
export const TOP_W = 0.38;
export const TOP_DEPTH = 0.46;
export const TOP_D = TOP_DEPTH * 0.82;
export const TEXT_BOX_ASPECT = TOP_D / TOP_W; // height / width

export const LECTERN_TEXT_DEFAULTS = { align: 'center', fontSize: 0.14, weight: 500 };

// Wraps on explicit newlines first (so a deliberate line break the admin typed is always
// honored), then word-wraps within each of those lines to fit maxWidth.
export function wrapCanvasLines(ctx, text, maxWidth) {
  const manualLines = text.split(/\n/);
  const lines = [];
  manualLines.forEach((manualLine) => {
    const words = manualLine.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); return; }
    let line = '';
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(test).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
  });
  return lines;
}

export function drawLecternText(ctx, pxW, pxH, text, style = {}) {
  const align = style.align || LECTERN_TEXT_DEFAULTS.align;
  const fontSizeFrac = style.fontSize || LECTERN_TEXT_DEFAULTS.fontSize;
  const weight = style.weight || LECTERN_TEXT_DEFAULTS.weight;

  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(0, 0, pxW, pxH);
  ctx.fillStyle = '#2a2620';
  ctx.textBaseline = 'middle';
  const fontSize = Math.round(pxH * fontSizeFrac);
  ctx.font = `${weight} ${fontSize}px ThmanyahSerif, PlexArabic, PlexLatin, sans-serif`;

  const pad = pxW * 0.08;
  const maxWidth = pxW * 0.84;
  const lines = (text ? wrapCanvasLines(ctx, text, maxWidth) : []).slice(0, 5);
  const lineHeight = fontSize * 1.3;
  const startY = pxH / 2 - ((lines.length - 1) * lineHeight) / 2;

  let x = pxW / 2;
  ctx.textAlign = 'center';
  if (align === 'left') { ctx.textAlign = 'left'; x = pad; }
  else if (align === 'right') { ctx.textAlign = 'right'; x = pxW - pad; }

  lines.forEach((line, i) => ctx.fillText(line, x, startY + i * lineHeight));
}

// Canvas text resolves its font synchronously at fillText()-time and never repaints when a
// @font-face swaps in later — unlike DOM text, a bake that ran before ThmanyahSerif finished
// downloading would silently keep the fallback font forever. Callers that create a
// CanvasTexture from a `redraw` closure should pass both here so the very first cold-cache
// load redraws once the real font is ready and flags the texture for re-upload.
export function refreshTextureOnFontReady(texture, redraw) {
  if (typeof document === 'undefined' || !document.fonts) return;
  document.fonts.ready.then(() => {
    redraw();
    texture.needsUpdate = true;
  });
}
