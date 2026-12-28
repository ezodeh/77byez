import * as THREE from 'three';
import { pick } from '../ui/language.js';
import { disposeObject3D, buildImagePlane } from './utils.js';
import { widthForPanel, heightForPanel } from '../data/layoutMath.js';
import { wrapCanvasLines, refreshTextureOnFontReady } from '../data/canvasText.js';
import { embedThumbUrl, embedHostLabel } from '../data/embeds.js';
import { buildC5Group, buildPanelFrameV2, buildPanelFloorSpill } from './panelMaterialExperiments.js';

// PREVIEW BRANCH ONLY (claude/c52-full-preview) — buildPanel() below is wired to the C5.2
// experimental glass/frame/floor-spill material from panelMaterialExperiments.js, validated
// in that file's own round-by-round comments. This branch exists purely so Ez can open and
// navigate the real, full 65-panel gallery on an actual device before approving anything —
// it is NOT merged into claude/landing-perf-sky or the dev branch, and must not be merged
// without explicit approval. The intensity scale (+35% over C5's own baseline) matches the
// value tested and approved in the 5-panel group verification round.
const C52_INTENSITY_SCALE = 1.35;

const PANEL_HEIGHT = 2.6;
const PANEL_DEPTH = 0.12;
const MARGIN = 0.1;
const CONTENT_MARGIN = 0.04;
const TITLE_CONTENT_GAP = 0.05;

// A millimeters-scale gap in front of the glass reads as "printed on the same surface" —
// the glass's own refraction/Fresnel sheen right at that boundary bleeds into anything
// that close. A real, visually obvious gap (centimeters, not millimeters) is what actually
// makes admin-placed content read as a separate thing floating just in front of the glass
// rather than fused into it.
const BACKING_FRONT_OFFSET = PANEL_DEPTH / 2 + 0.03;
const CONTENT_FRONT_OFFSET = PANEL_DEPTH / 2 + 0.045;

export { widthForPanel };

// The work's own uploaded cover photo, if the admin has set one — falls back to the
// title-only glass look when there isn't one yet (most works don't, at first).
function panelCoverSrc(panel) {
  return panel.works.find((w) => w.cover?.src)?.cover?.src || '';
}

// The admin's freeform photo/video arrangement from the panel builder, if any — takes
// priority over the plain single-cover layout.
function panelLayoutItems(panel) {
  return panel.works.find((w) => w.panelLayout?.length)?.panelLayout || [];
}

function buildVideoPlane(src, w, h) {
  const video = document.createElement('video');
  video.src = src;
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  // Some browsers throttle decoding (or refuse to keep sampling frames into a WebGL
  // texture at all) for a <video> that was never attached to the document — kept out
  // of the visible layout via off-screen positioning rather than display:none, since
  // some engines pause decode entirely for display:none media.
  video.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(video);
  const tex = new THREE.VideoTexture(video);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Not `transparent: true` — a video frame has no alpha channel, so marking it
  // transparent only put it in the same blended/sorted render queue as the glass panel
  // body behind it, letting that glass tint bleed through instead of showing a solid frame.
  // depthWrite stays default (true) for the same reason as buildImagePlane: an opaque
  // plane that doesn't write depth leaves nothing for the glass body's later transparent
  // pass to test against, so it paints over the video instead of being occluded by it.
  // fog: false — see buildC5BackingMaterial in panelMaterialExperiments.js: this plane is
  // part of the panel's own self-illuminated content and must not fade to the scene's
  // near-black fog colour at ordinary gallery walking distance.
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.userData.videoEl = video;
  return mesh;
}

// A freeform caption placed directly on the panel's glass, admin-typed in the panel
// builder — white with a dark shadow (not the panel title's solid dark-on-glass look)
// since this can land on top of an arbitrary photo/video, not just the empty glass.
function buildTextItemTexture(text, pxW, pxH, item = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = pxW; canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  const draw = () => {
    ctx.clearRect(0, 0, pxW, pxH);
    ctx.textBaseline = 'middle';
    const weight = item.weight || 700;
    const fontSize = Math.round(pxH * 0.2);
    ctx.font = `${weight} ${fontSize}px ThmanyahSerif, PlexArabic, PlexLatin, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = pxH * 0.05;
    ctx.shadowOffsetY = pxH * 0.015;

    const align = item.align || 'center';
    const pad = pxW * 0.06;
    const maxWidth = pxW * 0.88;
    const lines = wrapCanvasLines(ctx, text || '', maxWidth).slice(0, 8);
    const lineHeight = fontSize * 1.25;
    const startY = pxH / 2 - ((lines.length - 1) * lineHeight) / 2;

    let x = pxW / 2;
    ctx.textAlign = 'center';
    if (align === 'left') { ctx.textAlign = 'left'; x = pad; }
    else if (align === 'right') { ctx.textAlign = 'right'; x = pxW - pad; }
    lines.forEach((line, i) => ctx.fillText(line, x, startY + i * lineHeight));
  };
  draw();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  refreshTextureOnFontReady(tex, draw);
  return tex;
}

function buildTextItemPlane(item, w, h) {
  const pxW = 512, pxH = Math.max(64, Math.round(pxW * (h / w)));
  const mat = new THREE.MeshBasicMaterial({ map: buildTextItemTexture(item.text, pxW, pxH, item), transparent: true, depthWrite: false, fog: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

let cachedPlayIconTexture = null;
function playIconTexture() {
  if (cachedPlayIconTexture) return cachedPlayIconTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(10,10,12,0.6)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  const r = size * 0.2;
  ctx.beginPath();
  ctx.moveTo(size / 2 - r * 0.45, size / 2 - r * 0.85);
  ctx.lineTo(size / 2 - r * 0.45, size / 2 + r * 0.85);
  ctx.lineTo(size / 2 + r * 0.95, size / 2);
  ctx.closePath();
  ctx.fill();
  cachedPlayIconTexture = new THREE.CanvasTexture(canvas);
  return cachedPlayIconTexture;
}

// An embed (YouTube, Instagram, …) can't be rendered as a WebGL texture (a live iframe
// can't be sampled into one) — this shows a thumbnail with a play badge instead. Full
// playback happens in the popup's real iframe embed when the visitor opens the work.
function buildThumbBadgePlane(thumbUrl, w, h) {
  const group = new THREE.Group();
  group.add(buildImagePlane(thumbUrl, w, h));

  const iconSize = Math.min(w, h) * 0.34;
  const iconMat = new THREE.MeshBasicMaterial({ map: playIconTexture(), transparent: true, depthWrite: false, fog: false });
  const icon = new THREE.Mesh(new THREE.PlaneGeometry(iconSize, iconSize), iconMat);
  icon.position.z = 0.002;
  group.add(icon);
  return group;
}

let cachedEmbedTileTexture = null;
// A generic tile for embeds with no reliable thumbnail source (anything that isn't
// YouTube or Instagram) — just the source domain, so it still reads as "a real link to
// somewhere", not a broken image.
function embedTileTexture(hostLabel) {
  const key = hostLabel || 'embed';
  if (cachedEmbedTileTexture?.key === key) return cachedEmbedTileTexture.tex;
  const pxW = 512, pxH = 512;
  const canvas = document.createElement('canvas');
  canvas.width = pxW; canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  const draw = () => {
    ctx.fillStyle = '#17171c';
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.fillStyle = '#d8d8de';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(pxW * 0.09)}px ThmanyahSerif, PlexArabic, PlexLatin, sans-serif`;
    ctx.fillText(key, pxW / 2, pxH / 2);
  };
  draw();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  refreshTextureOnFontReady(tex, draw);
  cachedEmbedTileTexture = { key, tex };
  return tex;
}

function buildEmbedPlane(item, w, h) {
  const group = new THREE.Group();
  // Opaque tile — depthWrite stays default (true), same reasoning as buildImagePlane.
  const mat = new THREE.MeshBasicMaterial({ map: embedTileTexture(embedHostLabel(item.src)), fog: false });
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat));

  const iconSize = Math.min(w, h) * 0.34;
  const iconMat = new THREE.MeshBasicMaterial({ map: playIconTexture(), transparent: true, depthWrite: false, fog: false });
  const icon = new THREE.Mesh(new THREE.PlaneGeometry(iconSize, iconSize), iconMat);
  icon.position.z = 0.002;
  group.add(icon);
  return group;
}

// The admin builder's canvas uses screen conventions (origin top-left, y downward,
// x/y = top-left corner as a 0-1 fraction of the canvas) — flipped here to Three.js's
// center-origin, y-up space. `side` mirrors position/rotation for the back-facing copy.
function buildFreeformLayer(panel, canvasW, canvasH, canvasBottomY, side) {
  const group = new THREE.Group();
  const videoEls = [];
  panelLayoutItems(panel).forEach((item) => {
    const w = Math.max(0.05, item.w) * canvasW;
    const h = Math.max(0.05, item.h) * canvasH;
    const centerXFrac = item.x + item.w / 2;
    const centerYFracFromTop = item.y + item.h / 2;
    const x = (centerXFrac - 0.5) * canvasW;
    const y = canvasBottomY + (1 - centerYFracFromTop) * canvasH;
    const rotRad = THREE.MathUtils.degToRad(item.rot || 0);
    const z = side === 'front' ? CONTENT_FRONT_OFFSET : -CONTENT_FRONT_OFFSET;
    const rotZ = side === 'front' ? -rotRad : rotRad;
    // A caption is meant to sit as an overlay (on the glass, or on top of a photo it
    // shares the canvas with) — everything else is opaque rectangular content, and gets
    // its own backing sized and positioned to exactly match it, not the whole content
    // area, so it doesn't show as a block bigger than the item itself.
    if (item.type !== 'text') {
      const backing = buildContentBacking(w, h);
      backing.position.set(x, y, side === 'front' ? BACKING_FRONT_OFFSET : -BACKING_FRONT_OFFSET);
      if (side === 'back') backing.rotation.y = Math.PI;
      backing.rotation.z = rotZ;
      group.add(backing);
    }
    let mesh;
    if (item.type === 'video') mesh = buildVideoPlane(item.src, w, h);
    else if (item.type === 'youtube') mesh = buildThumbBadgePlane(embedThumbUrl(item), w, h);
    // Instagram's hotlinkable-thumbnail convention isn't reliable enough to build a 3D
    // texture on — it gets blocked for third-party sites — so it gets the same generic
    // tile as any other embed here; the real image still plays for visitors, since the
    // popup uses Instagram's own sanctioned /embed/ iframe endpoint instead of hotlinking.
    else if (item.type === 'embed' || item.type === 'instagram') mesh = buildEmbedPlane(item, w, h);
    else if (item.type === 'text') mesh = buildTextItemPlane(item, w, h);
    else mesh = buildImagePlane(item.src, w, h);
    mesh.position.set(x, y, z);
    if (side === 'back') mesh.rotation.y = Math.PI;
    mesh.rotation.z = rotZ;
    group.add(mesh);
    if (mesh.userData.videoEl) videoEls.push({ el: mesh.userData.videoEl, mesh });
  });
  return { group, videoEls };
}

let cachedGlassNormalTexture = null;
// Real float glass is never perfectly flat — a very slight, large-scale roll to the
// surface is what breaks a specular highlight into the soft, organic sheen that reads as
// glass rather than the dead-flat mirror plastic looks like. Built from a few overlapping
// low-frequency sine waves (cheap, no noise library) and their exact analytic derivatives,
// rather than sampled/blurred noise, so the slope is smooth with no per-pixel grain.
function glassNormalTexture() {
  if (cachedGlassNormalTexture) return cachedGlassNormalTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const waves = [
    { fx: 6.3, fy: 2.1, amp: 0.5, phase: 0 },
    { fx: 3.7, fy: -5.2, amp: 0.3, phase: 1.7 },
    { fx: 9.1, fy: 7.8, amp: 0.2, phase: 4.2 },
  ];
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      let dHdx = 0, dHdy = 0;
      for (const w of waves) {
        const c = Math.cos(nx * w.fx + ny * w.fy + w.phase) * w.amp;
        dHdx += w.fx * c;
        dHdy += w.fy * c;
      }
      // Surface normal from the height field's gradient, then packed into RGB the way a
      // standard tangent-space normal map expects (XY = tilt, Z = mostly-flat-up).
      const len = Math.hypot(dHdx, dHdy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dHdx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dHdy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len) * 0.5 * 255 + 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedGlassNormalTexture = new THREE.CanvasTexture(canvas);
  cachedGlassNormalTexture.wrapS = cachedGlassNormalTexture.wrapT = THREE.RepeatWrapping;
  return cachedGlassNormalTexture;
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
  // Used to fade to 0 opacity by h*0.32 — only the near third of the panel's height ever
  // got any glow at all, with the rest landing on true unlit black (no other light reaches
  // the gallery's panels; see the hemisphere ground-colour fix in scene.js). Reaching
  // almost the full height, and never quite fading to literal zero, keeps a soft glow
  // everywhere instead of a hard cutoff into black partway down.
  const bottom = ctx.createLinearGradient(0, h, 0, h * 0.02);
  bottom.addColorStop(0, `rgba(${warm},0.95)`);
  bottom.addColorStop(1, `rgba(${warm},0.1)`);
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
function buildTitleTexture(text, pxW, pxH, fontScale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = pxW; canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  const draw = () => {
    ctx.clearRect(0, 0, pxW, pxH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0c0c0e';

    const maxTextWidth = pxW * 0.86;
    let fontSize = Math.round(pxW * 0.1 * fontScale);
    ctx.font = `700 ${fontSize}px ThmanyahSerif, PlexArabic, PlexLatin, sans-serif`;
    while (ctx.measureText(text).width > maxTextWidth && fontSize > pxW * 0.045 * fontScale) {
      fontSize -= 2;
      ctx.font = `700 ${fontSize}px ThmanyahSerif, PlexArabic, PlexLatin, sans-serif`;
    }
    ctx.fillText(text, pxW / 2, pxH / 2);
  };
  draw();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  refreshTextureOnFontReady(tex, draw);
  return tex;
}

// A thin opaque backing sits between the transmissive glass and any admin-placed content
// (photos/videos/text). Opaque, and depthWrite stays default (true) for the same reason
// as buildImagePlane — this is what actually stops the glass body from painting over the
// content in its own later transparent pass, not just a visual buffer against its glow.
// Exported alongside buildTitlePlane, same reason.
export function buildContentBacking(w, h) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x111114 });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// Exported for the same reason as buildCurrentPanelBodyMaterial above: the material
// comparison harness needs to render realistic title/content planes on its test panels,
// not just a bare glass box, and reusing the real functions means it can never silently
// drift from what buildPanel() itself actually produces.
export function buildTitlePlane(panel, w, h, fontScale = 1) {
  const tex = buildTitleTexture(pick(panel.title), 1024, Math.max(160, Math.round(1024 * (h / w))), fontScale);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// Extracted unchanged from buildPanel() below so the production material and the
// experimental comparison (panelMaterialExperiments.js) build from exactly the same
// definition — no risk of the comparison's "current" column silently drifting from what's
// actually deployed.
export function buildCurrentPanelBodyMaterial(hasArt) {
  return new THREE.MeshPhysicalMaterial({
    // Was a flat near-white (0xeef2f6) for every panel. On a physical material that's an
    // opaque diffuse albedo, and a light one scatters ambient/hemisphere light evenly across
    // the whole surface regardless of viewing angle — exactly what reads as "painted plastic
    // sign" rather than glass: real glass's own body has almost no diffuse colour of its
    // own, what you see is always either a reflection (angle-dependent, via clearcoat/envMap
    // below) or something transmitted through it. Darkened for the hasArt case, where a
    // bare-glass look is wanted and the photo/video content in front covers most of the
    // box's own face anyway (so this mostly shows at the uncovered glass margins, where
    // dark/neutral actually reads better than bright white). Left light for the bare,
    // title-only case: that title is a mostly-transparent text decal, not its own opaque
    // backing — the box's own colour IS the visible "page" it needs to read against, so
    // darkening it there just erased the text (dark-on-dark) rather than making glass.
    color: hasArt ? 0x0c0d10 : 0xeef2f6,
    // Transmission lets you see through the ENTIRE box thickness, not just to its own
    // outer surface — with content mirrored on both the front and back faces, that meant
    // the back side's content ghosted faintly through onto the front view, doubled and
    // reversed, no matter how far in front of the glass the content itself sat. A bare
    // panel wants that see-through glow for its own sake, but once there's real art on
    // it, the box needs to actually stop being transparent, not just dimmer.
    // Lowered further still (0.12→0.06 bare, 0.04→0.02 art) on direct instruction after
    // the first drop (from 0.35/0.08) wasn't enough on a real device. At the old values,
    // enough of whatever sat behind the panel — including the floor's own reflection —
    // showed through that a real device (bloom active) could show the floor reflector's
    // bright sky/dark-floor boundary as a hard line straight through the glass. Less
    // see-through, paired with the frostier roughness below, reads as real cast/
    // sandblasted glass instead of a clear pane, and keeps that boundary from reading
    // this hard.
    transmission: hasArt ? 0.02 : 0.06,
    // Was 0.1 — near mirror-clear, which is exactly what let that same floor reflection
    // show up as a sharp, legible shape (recognisable lectern silhouettes, a crisp
    // horizon) instead of a soft glow. Frosted/sandblasted glass blurs both what it
    // transmits and what it reflects; this is the "morph glass" look asked for.
    roughness: 0.32,
    clearcoat: 1,
    // Blurred (not mirror-sharp: that read as too hard/literal once the floor had
    // something worth reflecting), but envMapIntensity below needs to be strong enough
    // that the blur still reads as a bright, obviously-reflective sheen rather than fading
    // into a barely-there grey smudge — dialing roughness and intensity down together, as
    // a previous pass did, cancelled the reflection out almost entirely instead of just
    // softening it.
    // Raised from 0.12 alongside the base roughness above — the clearcoat is its own
    // separate layer and was still mirror-sharp enough on its own to show the same
    // legible floor-reflection shapes even with the base layer now frosted.
    clearcoatRoughness: 0.24,
    // Perfectly flat glass reads as plastic once there's a real highlight to catch —
    // actual float glass always has a very slight large-scale roll, which is what breaks a
    // highlight into the softer, organic sheen that sells it as glass. Scale kept tiny so
    // it reads as a subtle ripple, not a visible bump pattern.
    clearcoatNormalMap: glassNormalTexture(),
    clearcoatNormalScale: new THREE.Vector2(0.12, 0.12),
    // Raised from the original 1.7 — with the hasArt case's colour now dark instead of
    // painting over it, the reflection needs real strength of its own there to be the thing
    // that sells "glass" instead of reading as a dim, under-lit grey box.
    envMapIntensity: 2,
    thickness: 0.1,
    ior: 1.45,
    emissive: 0xfffaf3,
    // Was 1.2 for a bare panel — bright enough to blow out as flat bloomed white, burying
    // every reflection the clearcoat above is meant to show. Lowered so the edge-pooled
    // glow (edgeGlowTexture) still reads as light coming from inside/below the glass
    // without erasing the specular highlights that actually sell it as glass.
    // Same reasoning as before for the art case: the same brightness right behind an
    // admin's photo/video competes with it — the bloom and tone-mapping pipeline (see
    // effects.js) washes out the art sitting in front, reading as faded even though its
    // own material is fully opaque.
    emissiveIntensity: hasArt ? 0.45 : 0.3,
    emissiveMap: edgeGlowTexture(),
    // opacity used to be 0.92 here, on top of transmission — two different transparency
    // mechanisms stacked on each other. transmission already renders what's physically
    // behind the panel through it (Three.js's dedicated transmission pass); alpha-blending
    // that result again at less than full opacity was flattening it toward a uniform milky
    // haze, which is a lot of what read as "not real glass" rather than glass you can
    // actually see into. transparent:true itself has to stay, though — dropping it changed
    // which render pass/queue this mesh sorts into, and a transmissive mesh marked opaque
    // started painting over the title/content planes sitting just in front of its own
    // surface instead of correctly depth-sorting against them.
    transparent: true,
    // Real volumetric colour instead of the flat opacity blend: attenuationColor/Distance
    // model how much of the panel's own tint the transmitted light picks up over the
    // distance it travels through the glass (Beer-Lambert absorption), paired with
    // thickness — not a flat diffuse `color` mix.
    attenuationColor: 0xcfe8ef,
    attenuationDistance: 0.6,
  });
}

export function buildPanel(panel, panelEnv) {
  const width = widthForPanel(panel);
  const height = heightForPanel(panel, PANEL_HEIGHT);
  const group = new THREE.Group();
  group.name = `panel-${panel.id}`;

  const layoutItems = panelLayoutItems(panel);
  const coverSrc = panelCoverSrc(panel);
  const hasArt = layoutItems.length > 0 || !!coverSrc;

  // PREVIEW: C5.2 two-layer opal glass + satin-anodized frame + real floor-lying light
  // spill, replacing the old single-material body + buildLightPool. Glass reaches the
  // floor — no leg posts, no gap underneath (frame is separately grounded below floor
  // level, see panelMaterialExperiments.js's FRAME_EMBED).
  const glass = buildC5Group(width, height, PANEL_DEPTH, hasArt, C52_INTENSITY_SCALE);
  glass.position.y = height / 2;
  if (panelEnv) {
    glass.userData.backing.material.envMap = panelEnv;
    glass.userData.cover.material.envMap = panelEnv;
  }
  group.add(glass);

  const frame = buildPanelFrameV2(width, height, PANEL_DEPTH, 'satinAnodized');
  frame.position.y = height / 2;
  if (panelEnv) frame.userData.material.envMap = panelEnv;
  group.add(frame);

  group.add(buildPanelFloorSpill(width));
  const titleW = width - MARGIN * 2;
  // Per-work admin override (panel builder) to hide the title entirely or scale its
  // auto-fit font size — only meaningful for a single-work panel, same as the glass
  // width/height overrides, since a grouped panel's title belongs to the whole group.
  const titleSource = panel.works?.length === 1 ? panel.works[0] : null;
  const titleHidden = titleSource?.titleHidden === true;
  const titleFontScale = titleSource?.titleFontScale > 0 ? titleSource.titleFontScale : 1;
  // The title always sits as a bold header band pinned near the top of the glass —
  // with any art (a builder layout or a plain cover), that art fills the region below
  // it; with nothing yet (most works, until the admin adds some), the title alone sits
  // at the top with the rest of the glass left as plain glowing glass.
  const titleH = titleHidden ? 0 : (hasArt ? Math.min(0.4, height * 0.15) : Math.min(0.6, height * 0.22));
  const titleMarginTop = 0.18;
  const titleY = height - titleMarginTop - titleH / 2;

  const current = { front: null, back: null };
  if (!titleHidden) {
    current.front = buildTitlePlane(panel, titleW, titleH, titleFontScale);
    current.back = buildTitlePlane(panel, titleW, titleH, titleFontScale);
    current.front.position.set(0, titleY, PANEL_DEPTH / 2 + 0.004);
    current.back.rotation.y = Math.PI;
    current.back.position.set(0, titleY, -(PANEL_DEPTH / 2 + 0.004));
    group.add(current.front, current.back);
  }

  let videoEls = [];
  const contentTopY = titleHidden ? height - titleMarginTop : height - titleMarginTop - titleH - TITLE_CONTENT_GAP;
  const contentBottomMargin = 0.1;
  if (layoutItems.length) {
    // The builder's canvas covers the glass below the title band, closer to it and
    // wider than the title's own margin — the canvas is meant to fill as much of the
    // glass as it reasonably can. Each item gets its own backing sized to itself (inside
    // buildFreeformLayer), not one big backing behind the whole canvas — most items
    // don't fill the entire area.
    const canvasBottomY = contentBottomMargin;
    const canvasH = contentTopY - contentBottomMargin;
    const canvasW = width - CONTENT_MARGIN * 2;
    const front = buildFreeformLayer(panel, canvasW, canvasH, canvasBottomY, 'front');
    const back = buildFreeformLayer(panel, canvasW, canvasH, canvasBottomY, 'back');
    group.add(front.group, back.group);
    videoEls = front.videoEls;
  } else if (coverSrc) {
    const imgH = Math.min(height * 0.62, contentTopY - contentBottomMargin);
    const imgW = width - CONTENT_MARGIN * 2;
    const imgY = contentTopY - imgH / 2;
    const backingFront = buildContentBacking(imgW, imgH);
    const backingBack = buildContentBacking(imgW, imgH);
    backingFront.position.set(0, imgY, BACKING_FRONT_OFFSET);
    backingBack.rotation.y = Math.PI;
    backingBack.position.set(0, imgY, -BACKING_FRONT_OFFSET);
    group.add(backingFront, backingBack);
    const imgFront = buildImagePlane(coverSrc, imgW, imgH);
    const imgBack = buildImagePlane(coverSrc, imgW, imgH);
    imgFront.position.set(0, imgY, CONTENT_FRONT_OFFSET);
    imgBack.rotation.y = Math.PI;
    imgBack.position.set(0, imgY, -CONTENT_FRONT_OFFSET);
    group.add(imgFront, imgBack);
  }

  group.userData.panel = panel;
  group.userData.width = width;
  group.userData.videoEls = videoEls;
  group.userData.refreshArt = () => {
    if (titleHidden) return; // nothing built for the title in this case, nothing to refresh
    group.remove(current.front, current.back);
    disposeObject3D(current.front);
    disposeObject3D(current.back);
    current.front = buildTitlePlane(panel, titleW, titleH, titleFontScale);
    current.front.position.set(0, titleY, PANEL_DEPTH / 2 + 0.004);
    current.back = buildTitlePlane(panel, titleW, titleH, titleFontScale);
    current.back.rotation.y = Math.PI;
    current.back.position.set(0, titleY, -(PANEL_DEPTH / 2 + 0.004));
    group.add(current.front, current.back);
  };

  return group;
}
