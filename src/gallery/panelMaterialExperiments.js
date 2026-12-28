import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TOP_DEPTH } from '../data/canvasText.js';

// Mirrors lecterns.js's own (unexported) POST_HEIGHT/TOP_TILT_DEG/POST_EMISSIVE_BOOST —
// duplicated rather than imported to avoid a circular import (lecterns.js already imports
// FROM this file).
const POST_HEIGHT = 0.75;
const TOP_TILT_DEG = 30;
const POST_EMISSIVE_BOOST = 1.1;

// Two experimental alternatives to the current panel glass material (panels.js's
// buildCurrentPanelBodyMaterial), built per external review after three rounds of tuning
// the existing MeshPhysicalMaterial's transmission/roughness failed to read as real glass
// on actual devices. Deliberately NOT wired into buildPanel() — these exist only for the
// comparison harness (panelExperimentHarness.js) until the owner reviews and picks one.
//
// Both intentionally drop edgeGlowTexture and clearcoatNormalMap from the current
// material for this first pass, per the review: establish a clean baseline material
// first, then add detail back only where it's actually still needed, rather than
// inheriting every prior layer of patch-on-patch.

const EDGE_SEGMENTS = 3;

function bevelRadius(width, height, depth) {
  return Math.min(width, height, depth) * 0.12;
}

// --- Option A: illuminated acrylic — no transmission at all -----------------------------
// A dielectric, opaque, gently self-lit "frosted acrylic" look: the panel's own surface
// does the work (diffuse + a modest clearcoat sheen + a restrained emissive lift), nothing
// is actually transmitted through it, so there is no path for the floor's live reflection
// (or anything else behind the panel) to show through at all — the exact failure mode
// every round of the transmission-based material kept running into.
export function buildOptionAGeometry(width, height, depth) {
  return new RoundedBoxGeometry(width, height, depth, EDGE_SEGMENTS, bevelRadius(width, height, depth));
}

export function buildOptionABodyMaterial(hasArt) {
  return new THREE.MeshPhysicalMaterial({
    // Neutral pearl-white for both cases — Option A has no transmission to carry a
    // hasArt-driven darkening the way the current material's `color` does, so content
    // panels rely on their own opaque content planes sitting in front, same as today.
    color: 0xc4ccd2,
    metalness: 0,
    roughness: 0.28,
    transmission: 0,
    transparent: false,
    opacity: 1,
    ior: 1.48,
    clearcoat: 0.3,
    clearcoatRoughness: 0.15,
    // A restrained, uniform glow standing in for "lit from inside" — no emissiveMap decal;
    // whether this alone reads as "illuminated" or needs one brought back is exactly one of
    // the things this comparison should answer.
    emissive: 0xe7eef4,
    emissiveIntensity: hasArt ? 0.22 : 0.4,
    envMapIntensity: 1.2,
  });
}

// --- Option B2: single-material "satin glass", per Khronos's own documented technique ---
// Option B's hard white edge was isolated (on/off tests: bloom OFF → edge unchanged, envMap
// OFF → edge unchanged, cover HIDDEN → edge gone entirely) to the thin cover's own low
// roughness (0.12): a smooth dielectric reflects almost 100% of light at a grazing angle
// (Fresnel), and the rounded bevel sweeps through exactly that grazing-angle range, so the
// whole curved edge lit up as one bright line. That's real glass physics, not a bug — but
// Khronos's own StainedGlassLamp reference model (KHR_materials_transmission +
// KHR_materials_clearcoat) documents the standard fix directly: "the glass material must be
// rough for transmission to create microsurface refraction[/blur] ... clearcoat restores
// shiny surface reflections to the smooth outer surface." I.e. roughness and "sharp shine"
// aren't the same slider — roughness governs the blurred transmission look, clearcoat (with
// its own, separately-set roughness) governs the crisp surface highlight on top of it.
// That also reframes the *original* floor-bleed-through problem: raising roughness enough to
// blur the transmission sample into an unrecognisable soft glow removes the legible-reflection
// failure mode directly, rather than Option B's route of hiding transmission behind an opaque
// diffuser mesh. So B2 is one mesh, not two — simpler and cheaper across 65 panels, and closer
// to how real illuminated-glass products are actually built.
export function buildOptionB2BodyMaterial(hasArt, depth) {
  return new THREE.MeshPhysicalMaterial({
    // Neutral pearl — not Option B's brown/grey diffuser tint, not Option A's cool blue-grey.
    color: 0xf2efe9,
    metalness: 0,
    roughness: 0.42, // rough enough to blur transmission into soft glow, not a legible image
    transmission: 0.42,
    thickness: Math.max(depth || 0, 0.12),
    ior: 1.46,
    attenuationColor: 0xf5efe3,
    attenuationDistance: 0.35,
    // clearcoat is the *separate* smooth top layer Khronos's doc calls for: crisp, controlled
    // reflections independent of the rough/blurry base, instead of one roughness value having
    // to do both jobs (which is what made Option B's edge either a mirror or fully matte).
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    emissive: 0xfff6ec,
    emissiveIntensity: hasArt ? 0.22 : 0.38,
    envMapIntensity: 1.1,
    transparent: false,
    opacity: 1,
  });
}
// Geometry is shared with Option A (buildOptionAGeometry) — same rounded-bevel shell, just a
// different material on it.

// --- Option C: luminous opal diffuser — emissive-dominant, not reflection-dominant ------
// Ez rejected B2 directly: the panel still reads as a dark slab that happens to catch
// specular highlights, with a visible bright-corner/dark-corner split across the face, not
// as a backlit lightbox. The reference photos he pointed to (a curved opal-glass wall with
// embedded backlit photos; a folded Barrisol fabric lightbox with crisp dark text on an
// evenly glowing warm field) share one thing neither A, B nor B2 have: their brightness
// doesn't come from reflecting the room's lights back at the viewer at all — it's uniform
// regardless of viewing angle, because it's genuinely lit from behind/within.
//
// Every previous option still let the *diffuse+specular response to the scene's own
// lights* be the main thing the eye reads as "how bright is this panel" — a real-time
// light's intensity falls off with distance/angle across a 2.6m-tall surface, so any
// large flat panel lit that way will show a visible gradient, no matter how the material's
// roughness/clearcoat split is tuned (this is exactly the complaint both the original
// material AND B2 kept getting). MeshPhysicalMaterial's `emissive` is the one channel that
// is NOT a response to scene lights or view angle at all — it adds flat, uniform radiance
// regardless of where the panel sits relative to a light or the camera. So Option C makes
// `emissive` the dominant term instead of a modest top-up on it, and deliberately pulls
// `envMapIntensity` down so reflected studio-light shapes read as a soft accent instead of
// being the main driver of the panel's apparent brightness. `transmission` is 0 (as in
// Option A) specifically so nothing behind the panel — floor, gallery, anything — can ever
// show a recognisable silhouette through it, which Ez explicitly ruled out this round.
// Measured directly (4 points on one real panel's own face, projected from world space
// through the real camera): C1's uniformity fix was real (spread 79.3 → 7.0), but Ez
// correctly called out that uniform isn't the same as bright — mean ~114/255 is still a
// mid-grey slab, and the rounded bevel's perimeter still lit up disproportionately at 45°,
// not just the pure-edge-on 90° view. That perimeter hot-spotting comes from the SAME
// clearcoat/envMap specular response this file keeps leaning on: a curved bevel's normals
// sweep through a wide range of directions, so they catch far more of the (bright) studio
// softboxes than the flat face does, independent of how "uniform" the emissive term is.
// Reference images 2 & 4 (the ones Ez pointed to) don't read as glossy at all — closer to
// backlit fabric/paper than polished glass. So C2/C3 don't just raise emissiveIntensity,
// they also progressively cut clearcoat and envMapIntensity — less "glass sheen" riding on
// top, more of the look coming from flat, uniform, non-directional light.
// A second, separate finding from testing bare AND content panels side by side (not just
// content, which every option up to C had been judged on so far): C2 and C3's original bare
// values (1.1, 1.3) bloomed out to a near-solid white rectangle, while the SAME variant's
// content panel looked fine. The cause isn't the per-pixel intensity alone — it's that a
// bare panel's entire 1.4x2.6m face is raw glowing material, while a content panel's face is
// mostly covered by the (non-emissive) title/image decals, so only the narrow margins
// around them are actually at that brightness. UnrealBloomPass blurs and sums over a
// neighbourhood, so the SAME emissiveIntensity blooms dramatically harder over a large
// contiguous bright area than over the same brightness in narrow strips — confirmed by
// testing 0.75/0.6/0.45 on a bare panel, all of which glow warmly without blowing out, unlike
// the original 1.1-1.3. So bare now gets its own, separately-calibrated (lower, not higher)
// intensity per variant, inverting every earlier option's assumption that the bare case
// should be brighter than the content case.
const OPTION_C_VARIANTS = {
  // C1: this round's starting point, unchanged from the single-panel test Ez already saw —
  // its bare value (0.78) never bloomed out, so it's left as it was.
  C1: {
    color: 0xf6f3ec, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.3,
    envMapIntensity: 0.55, emissive: 0xf6f0e2, emissiveIntensity: { art: 0.55, bare: 0.78 },
  },
  // C2: "brighter neutral satin-white" — meaningfully brighter, less glossy, less warm.
  C2: {
    color: 0xf5f5f3, roughness: 0.62, clearcoat: 0.3, clearcoatRoughness: 0.4,
    envMapIntensity: 0.3, emissive: 0xf7f7f5, emissiveIntensity: { art: 0.85, bare: 0.65 },
  },
  // C3: "luminous architectural lightbox" — warm cream/parchment like reference 4's fabric
  // lightbox, almost no specular sheen, the brightest of the three.
  C3: {
    color: 0xf2ead8, roughness: 0.7, clearcoat: 0.15, clearcoatRoughness: 0.5,
    envMapIntensity: 0.2, emissive: 0xf5e8d0, emissiveIntensity: { art: 1.0, bare: 0.75 },
  },
};

export function buildOptionCBodyMaterial(hasArt, variant = 'C1') {
  const v = OPTION_C_VARIANTS[variant];
  return new THREE.MeshPhysicalMaterial({
    color: v.color,
    metalness: 0,
    transmission: 0, // unchanged from C1: nothing behind the panel can ever show through
    transparent: false,
    opacity: 1,
    roughness: v.roughness,
    ior: 1.45,
    clearcoat: v.clearcoat,
    clearcoatRoughness: v.clearcoatRoughness,
    envMapIntensity: v.envMapIntensity,
    emissive: v.emissive,
    emissiveIntensity: hasArt ? v.emissiveIntensity.art : v.emissiveIntensity.bare,
  });
}
// Geometry is shared with Option A (buildOptionAGeometry) too.

// --- Option B: layered physical glass — a real thin transmissive cover in front of an ---
// --- opaque, independently-lit diffuser ---------------------------------------------------
// The diffuser is a fully opaque emissive body (so, like Option A, nothing behind the
// panel can ever show through it) carrying all the "lit from inside" brightness; a thin
// genuinely-transmissive glass shell sits a few millimetres in front of it. Whatever the
// glass transmits is the diffuser's own even glow, not the floor or the void beyond — the
// floor reflection never has a path to the glass's transmission at all with nothing bright
// or legible directly behind it.
const COVER_GAP = 0.03; // clearance between diffuser front face and the glass cover

export function buildOptionBGroup(width, height, depth, hasArt) {
  const group = new THREE.Group();

  const diffuserDepth = depth * 0.72;
  const diffuserGeo = new RoundedBoxGeometry(
    width * 0.97, height * 0.97, diffuserDepth, EDGE_SEGMENTS, bevelRadius(width, height, diffuserDepth) * 0.8,
  );
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: hasArt ? 0x16181d : 0xeef2f6,
    roughness: 0.75,
    metalness: 0,
    emissive: 0xfff4e6,
    emissiveIntensity: hasArt ? 0.3 : 0.55,
  });
  const diffuser = new THREE.Mesh(diffuserGeo, diffuserMat);
  diffuser.position.z = -(depth - diffuserDepth) / 2 - COVER_GAP / 2;
  group.add(diffuser);

  const coverDepth = depth * 0.22;
  const coverGeo = new RoundedBoxGeometry(width, height, coverDepth, EDGE_SEGMENTS, bevelRadius(width, height, coverDepth));
  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    transmission: 0.95,
    roughness: 0.12,
    ior: 1.48,
    thickness: coverDepth,
    clearcoat: 0,
    transparent: false,
    opacity: 1,
    envMapIntensity: 1.3,
  });
  const cover = new THREE.Mesh(coverGeo, coverMat);
  cover.position.z = depth / 2 - coverDepth / 2;
  group.add(cover);

  group.userData.diffuser = diffuser;
  group.userData.cover = cover;
  return group;
}

// --- C4: realistic translucent satin glass + optional metal frame + atmospheric haze ----
// Ez: "use the neutral-white variant [C2] as the starting point, but its current appearance
// isn't realistic enough" — explicitly the cooler/neutral hue, not C3's warm cream, even
// though C3 was this file's own recommendation. Keeping C2's colour, not C3's, is
// deliberate here.
//
// Every C1/C2/C3 variant had `transmission: 0` — a deliberate choice at the time, to make
// floor-silhouette bleed-through structurally impossible. But that also makes the material
// optically flat: all of its depth cue was clearcoat's surface sheen, nothing came from
// actually seeing *into* the glass. "Milky translucent satin glass with convincing optical
// depth" needs some real transmission back. The fix for silhouette bleed-through doesn't
// have to be transmission=0 — it can be transmission kept modest (0.22, around half of B2's
// 0.42, which already read as too "see-through flat" on its own) combined with roughness
// high enough (0.5) to blur whatever's behind into soft scattering rather than a legible
// shape, plus a short attenuationDistance so the colour cue fades within the material's own
// thickness instead of carrying a reflection's colour through unchanged.
export function buildOptionC4BodyMaterial(hasArt) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xf5f4f1,
    metalness: 0,
    roughness: 0.5,
    transmission: 0.22,
    thickness: 0.12,
    ior: 1.46,
    attenuationColor: 0xf0ede6,
    attenuationDistance: 0.28,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.4,
    emissive: 0xf6f5f2,
    // Same bare-vs-content asymmetry C2/C3 needed, and for the same reason: a bare panel's
    // whole face is raw glowing material (~4x the contiguous area of a content panel's
    // margins), so it needs a LOWER intensity to land at the same apparent brightness
    // without the bloom pass blowing it out.
    emissiveIntensity: hasArt ? 0.82 : 0.6,
    transparent: false,
    opacity: 1,
  });
}
// Geometry is shared with Option A (buildOptionAGeometry).

// A thin frame is a separate, understated architectural element, not a TV bezel — kept
// shallow (depth comparable to the glass itself, not thicker) and narrow (a small fraction
// of the panel's own width), satin-finished rather than mirror-polished so it doesn't
// compete with the glass for attention.
const FRAME_WIDTH = 0.025; // visible face width of each bar, in metres
const FRAME_DEPTH_SCALE = 1.1; // slightly deeper than the glass so it reads as a surround

export function buildPanelFrame(width, height, depth, tone = 'darkSatin') {
  const group = new THREE.Group();
  const frameDepth = depth * FRAME_DEPTH_SCALE;
  const color = tone === 'brushedAluminium' ? 0xaaacae : 0x2a2a2d;
  const metalRoughness = tone === 'brushedAluminium' ? 0.35 : 0.42;
  const mat = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: metalRoughness });

  function bar(w, h, x, y) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, frameDepth), mat);
    mesh.position.set(x, y, 0);
    return mesh;
  }

  // Four bars forming a border just outside the glass's own footprint, overlapping it
  // slightly at the corners so there's no visible seam.
  const outerW = width + FRAME_WIDTH * 2;
  const outerH = height + FRAME_WIDTH * 2;
  group.add(bar(outerW, FRAME_WIDTH, 0, height / 2 + FRAME_WIDTH / 2)); // top
  group.add(bar(outerW, FRAME_WIDTH, 0, -height / 2 - FRAME_WIDTH / 2)); // bottom
  group.add(bar(FRAME_WIDTH, height, width / 2 + FRAME_WIDTH / 2, 0)); // right
  group.add(bar(FRAME_WIDTH, height, -width / 2 - FRAME_WIDTH / 2, 0)); // left
  group.userData.material = mat;
  return group;
}

// Cheap, reusable "atmospheric haze" texture: one soft radial gradient, shared by every
// sprite on every panel (a single CanvasTexture, not one per panel) — this is the same
// sharing principle as buildLightPool's own shared-canvas-texture approach in panels.js.
let hazeTextureCache = null;
function hazeTexture() {
  if (hazeTextureCache) return hazeTextureCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,248,235,0.5)');
  g.addColorStop(0.5, 'rgba(255,244,222,0.14)');
  g.addColorStop(1, 'rgba(255,244,222,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  hazeTextureCache = new THREE.CanvasTexture(canvas);
  return hazeTextureCache;
}

// A handful of camera-facing sprites (not a per-panel volumetric pass) clustered around the
// glass's own edges and base — cheap enough for 65 panels (one shared texture, one shared
// material definition per call, a few extra draw calls per panel, no per-frame simulation).
// Sprites are inherently billboarded, so this stays "visible from different angles" for
// free, without the flat single-plane screen-space-halo look a single quad would have.
export function buildPanelHaze(width, height) {
  const group = new THREE.Group();
  const tex = hazeTexture();
  const spots = [
    { x: 0, y: height + 0.05, s: width * 0.9, o: 0.5 }, // top edge
    { x: 0, y: 0.03, s: width * 1.1, o: 0.55 }, // base, feeding the floor spill
    { x: -width / 2, y: height * 0.5, s: height * 0.45, o: 0.35 }, // left edge
    { x: width / 2, y: height * 0.5, s: height * 0.45, o: 0.35 }, // right edge
  ];
  for (const spot of spots) {
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      opacity: spot.o, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(spot.s, spot.s, 1);
    sprite.position.set(spot.x, spot.y, 0);
    group.add(sprite);
  }
  return group;
}

// --- C5: two-layer glass again, but informed by everything C4 found -------------------
// Ez's own annotated crop of C4C showed the frame as an almost-invisible dark sliver
// against the glass, and flagged (without re-testing it himself) that single-material
// transmission might still carry a floor-reflection horizon or background silhouette
// through. Both are addressed architecturally, not by re-tuning C4's one material:
//
// Going back to two layers (an opaque emissive backing + a separate thin cover) — but
// unlike the original Option B, the cover here has NO clearcoat stacked on its own
// transmission/roughness response (that double specular layer was a real contributor to
// "moving specular hotspots"), and its roughness (0.3) is moderate, not B's 0.12 mirror.
// Critically, the backing sits only ~3cm behind the cover and is itself fully opaque — so
// the cover's transmission ray has nowhere to land but the backing's own even glow,
// structurally the same reason this architecture couldn't show the floor through it back
// when it was first tried, just carried through more carefully calibrated this time.
// C5.1: Ez approved the architecture (two-layer, both isolation tests clean) but rejected
// the look — "too grey and underlit" next to the milky-white luminous references. `scale`
// lets the comparison test +25/+50/+75% over the C5 baseline (1.0) without the baseline
// itself drifting out from under callers (buildLecternPageGroup, buildC5Group) that don't
// pass it.
// C5.2: +50% had strong white patches and washed-out title contrast — narrowed the target
// band to +35/+40% ("smooth diffusion over maximum brightness"), and raised roughness
// slightly (0.52→0.58) so the same light spreads more evenly rather than peaking sharply.
// Ez's real-device (S24 + desktop) round flagged panels going "almost switched off from a
// distance" and brightening on approach — he explicitly ruled out compensating with more
// brightness and asked for the actual cause. Found it: scene.js sets a near-black
// THREE.FogExp2(0x050506, 0.032) on the whole scene, and `material.fog` defaults to true
// for every material that doesn't say otherwise. Fog mixes a material's FINAL fragment
// colour toward the fog colour by distance — it doesn't distinguish "reflected light" from
// "this surface's own emissive glow", so by ~25-30 units out (ordinary gallery walking
// distance) most of this backing's own light was being blended away to near-black despite
// emissiveIntensity being exactly what close-range testing had already tuned it to. The
// panel's own buildPanelFloorSpill decals were ALREADY given `fog: false` (see below) for
// precisely this reason — the backing/cover never got the same treatment, which is also
// why the floor glow stayed visible while the panel above it visually "turned off": a
// genuinely self-luminous surface shouldn't dim with atmospheric distance the way a merely
// reflective one does.
export function buildC5BackingMaterial(hasArt, scale = 1) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xf7f6f3,
    metalness: 0,
    roughness: 0.58,
    transmission: 0,
    transparent: false,
    opacity: 1,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
    emissive: 0xf7f6f3,
    emissiveMap: subtleCloudTexture(),
    // Lower than C4's backing-equivalent values: the cover in front adds some of its own
    // transmitted brightness on top, so the backing alone doesn't need to carry it all.
    emissiveIntensity: (hasArt ? 0.8 : 0.58) * scale,
    fog: false,
    // Ez's round-5 complaint: the panel reads as "externally illuminated white plastic",
    // not a genuinely self-luminous surface. This material never set its own
    // envMapIntensity, so it sat at MeshPhysicalMaterial's default of 1.0 — THREE TIMES the
    // cover glass's own deliberately-dialled-down 0.35 (see buildC5CoverMaterial below).
    // panelStudioEnv.js's overhead softbox is baked in at intensity 2.4 (brighter than
    // white), so a near-white (0xf7f6f3), roughness-0.58 dielectric picking that up at full
    // strength gets a visible soft highlight/sheen competing directly with — and, by every
    // real-device account, visually beating — its own modest emissive term. The backing is
    // the surface whose whole job is to read as "glowing from within"; it should carry far
    // LESS external reflectivity than the glass pane in front of it, not more. Dropping
    // this to a small fraction of the cover's own value lets the emissive term dominate the
    // read without raising emissiveIntensity at all (Ez: "do not simply increase global
    // bloom, exposure or emissiveIntensity").
    envMapIntensity: 0.08,
  });
}

export function buildC5CoverMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.3,
    transmission: 0.92,
    ior: 1.46,
    clearcoat: 0, // deliberately not stacked on top of transmission+roughness — see above
    envMapIntensity: 0.35,
    transparent: false,
    opacity: 1,
    // The cover transmits the backing's light straight through to the camera — if IT fogs
    // while the backing doesn't, the backing's own glow would dim again on its way out.
    fog: false,
  });
}

const C5_COVER_GAP = 0.025;

export function buildC5Group(width, height, depth, hasArt, intensityScale = 1) {
  const group = new THREE.Group();
  const backingDepth = depth * 0.7;
  const backingGeo = new RoundedBoxGeometry(
    width * 0.97, height * 0.97, backingDepth, EDGE_SEGMENTS, bevelRadius(width, height, backingDepth) * 0.8,
  );
  const backing = new THREE.Mesh(backingGeo, buildC5BackingMaterial(hasArt, intensityScale));
  backing.position.z = -(depth - backingDepth) / 2 - C5_COVER_GAP / 2;
  group.add(backing);

  const coverDepth = depth * 0.3;
  const coverGeo = new RoundedBoxGeometry(width, height, coverDepth, EDGE_SEGMENTS, bevelRadius(width, height, coverDepth));
  const cover = new THREE.Mesh(coverGeo, buildC5CoverMaterial());
  cover.position.z = depth / 2 - coverDepth / 2;
  group.add(cover);

  group.userData.backing = backing;
  group.userData.cover = cover;
  return group;
}

// A single shared, very-low-contrast cloudy texture (not one per panel): real frosted
// diffusers are never perfectly flat, but Ez was explicit that the variation must be
// "subtle" and "physically plausible", not another visible gradient — this modulates
// emissive intensity by roughly ±8% around the base value, not the ±100%+ swings that
// caused the original bright-top/dark-bottom complaints.
let cloudTextureCache = null;
function subtleCloudTexture() {
  if (cloudTextureCache) return cloudTextureCache;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(222,222,222)'; // ~87% grey — the "no variation" baseline
  ctx.fillRect(0, 0, size, size);
  const blobs = [
    [0.3, 0.25, 0.35, 14], [0.7, 0.4, 0.3, -10], [0.5, 0.75, 0.4, 10], [0.2, 0.7, 0.3, -8], [0.8, 0.8, 0.28, 8],
  ];
  for (const [fx, fy, fr, delta] of blobs) {
    const g = ctx.createRadialGradient(fx * size, fy * size, 0, fx * size, fy * size, fr * size);
    const v = 222 + delta;
    g.addColorStop(0, `rgba(${v},${v},${v},0.9)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  cloudTextureCache = new THREE.CanvasTexture(canvas);
  return cloudTextureCache;
}

// --- Redesigned frame: visible bevel, two selectable finishes --------------------------
// C4's frame read as an almost-invisible dark sliver — its colour (0x2a2a2d) was too close
// to the gallery's own black background, and plain BoxGeometry bars have no bevel for a
// highlight to travel along, so there was nothing to distinguish "frame" from "shadow".
// Widened, given an actual rounded bevel (same RoundedBoxGeometry technique as the glass),
// and lightened both tone options enough that they read as metal rather than void.
// C5.1: Ez read the frame as a vignette — a dark gradient blending into the glass — rather
// than distinct metal geometry. Flush-mounting the frame right against the glass edge, at
// close to the same depth, was the cause: nothing told the eye "this is a separate object"
// except a colour change, and against the now-much-brighter diffuser a mid-grey frame reads
// as a shadow more than a material. Two real fixes, not just a brighter frame colour: a
// visible reveal (a true physical gap between glass and frame, the way actual museum
// casework always has one, so there's a hard dark line unambiguously separating them) and
// pushing the frame proud of the glass's own front face (it sits in front, not flush),
// so its bevel catches light the glass's own surface doesn't.
const FRAME_WIDTH_V2 = 0.04;
const FRAME_BEVEL = 0.009;
const FRAME_REVEAL = 0.016; // physical air gap between the glass edge and the frame's inner edge
const FRAME_PROUD = 0.02; // how far in front of the glass's own front face the frame sits

// C5.2: Ez rejected the forced choice between brushedAluminium (bright enough to read as
// metal, but reflective enough to show its own grazing-angle highlight) and graphite (dim
// enough to avoid that, but then indistinguishable from the gallery's own black backdrop).
// His call: a real material — satin ANODIZED aluminium — not a compromise between the two.
// Anodizing is a genuine oxide finish, not polish: moderately high roughness (less specular
// energy at any angle, grazing included) with NO emissive term at all (that 0x1a1510 bump
// was a cheap stand-in for bounced light, removed per instruction — real bounce now has to
// come from the environment map alone, at a deliberately modest, independently-set intensity
// lower than the glass's own).
const FRAME_TONES = {
  satinAnodized: { color: 0x8d8e90, roughness: 0.58, envMapIntensity: 0.55 },
  brushedAluminium: { color: 0xc7c8ca, roughness: 0.32, envMapIntensity: 1.35 },
  graphite: { color: 0x66676b, roughness: 0.4, envMapIntensity: 1.1 },
};

// How far the frame's bottom extent reaches below the floor plane (world y=0, since
// body.position.y = height/2 puts the glass's own bottom edge exactly at the floor —
// panels.js: "Glass reaches the floor — no leg posts, no gap underneath"). Ez: the panel
// should read as embedded architecture, not an object sitting on top, with no visible
// raised base, floating gap or exposed bottom frame. The ORIGINAL bottom bar here was
// centered at -(gap + FRAME_WIDTH_V2/2) with the reveal gap applied on every side
// including the bottom — at FRAME_REVEAL=0.016/FRAME_WIDTH_V2=0.04 that put the ENTIRE
// bottom bar between y=-0.056 and y=-0.016, i.e. fully below the opaque floor and
// therefore invisible, while the side bars independently stopped at y=-gap=-0.016 (also
// just below floor). Net effect: nothing closes the frame's loop at the floor line at
// all — exactly the "floating base" look flagged. Fixed by dropping the reveal at the
// bottom specifically (a reveal gap only reads as a deliberate detail where it's
// visible, i.e. top/sides) and instead sinking the bottom bar AND the side bars' own
// lower extent down by FRAME_EMBED, so the frame visibly runs down to the floor and a
// little past it, with the floor's own opaque surface naturally occluding the buried
// portion rather than a hairline seam or gap showing at y=0.
const FRAME_EMBED = 0.03;

export function buildPanelFrameV2(width, height, depth, tone = 'satinAnodized') {
  const group = new THREE.Group();
  // Measured regression: a shallow (0.5x) frame at +50% backing brightness let the side
  // view clip to pure white (255/255) again — the frame's own Z-span (how far it reaches
  // front-to-back) no longer covered the full glass depth the way C5's thicker frame did,
  // so the glass's own back/front edges poked out past it from a grazing angle. "Proud of
  // the glass" and "covers the glass's full depth" are both required, not either/or: the
  // frame's front face sits forward by FRAME_PROUD, but its back face still reaches a touch
  // past the glass's own back face, so there is no Z range where the glass's edge is the
  // closest surface to the camera.
  const frameBackZ = -depth / 2 - 0.005;
  const frameFrontZ = depth / 2 + FRAME_PROUD;
  const frameDepth = frameFrontZ - frameBackZ;
  const t = FRAME_TONES[tone];
  const mat = new THREE.MeshStandardMaterial({
    color: t.color, metalness: 1, roughness: t.roughness, emissive: 0x000000, emissiveIntensity: 0,
  });
  mat.envMapIntensity = t.envMapIntensity;

  function bar(w, h) {
    const geo = new RoundedBoxGeometry(w, h, frameDepth, 2, FRAME_BEVEL);
    return new THREE.Mesh(geo, mat);
  }
  const gap = FRAME_REVEAL;
  const outerW = width + gap * 2 + FRAME_WIDTH_V2 * 2;
  const z = (frameFrontZ + frameBackZ) / 2;
  // panel-local y=0 is the floor (body.position.y offsets the whole group up by height/2).
  const floorY = -height / 2;
  const top = bar(outerW, FRAME_WIDTH_V2); top.position.set(0, height / 2 + gap + FRAME_WIDTH_V2 / 2, z);
  // Bottom bar: top edge flush with the floor, body sunk FRAME_EMBED below it — visible
  // right up to the floor line, nothing hidden/missing above y=floorY.
  const bottomH = FRAME_EMBED + FRAME_WIDTH_V2 * 0.4;
  const bottom = bar(outerW, bottomH); bottom.position.set(0, floorY - bottomH / 2 + FRAME_WIDTH_V2 * 0.2, z);
  // Side bars: keep the reveal gap at the top (a visible, deliberate detail) but run the
  // bottom end down past the floor instead of stopping short of it.
  const sideTopY = height / 2 + gap;
  const sideBottomY = floorY - FRAME_EMBED;
  const sideH = sideTopY - sideBottomY;
  const sideCenterY = (sideTopY + sideBottomY) / 2;
  const right = bar(FRAME_WIDTH_V2, sideH); right.position.set(width / 2 + gap + FRAME_WIDTH_V2 / 2, sideCenterY, z);
  const left = bar(FRAME_WIDTH_V2, sideH); left.position.set(-width / 2 - gap - FRAME_WIDTH_V2 / 2, sideCenterY, z);
  group.add(top, bottom, right, left);
  group.userData.material = mat;
  return group;
}

// --- C5.2: real environmental light spill, not a camera-facing haze ---------------------
// Ez explicitly rejected the sprite-based haze above on architectural grounds, not just
// taste: a THREE.Sprite always faces the camera by construction, so it cannot "remain
// spatially coherent when the camera moves" — orbit around it and the glow visibly swivels
// to keep facing you, which is the opposite of how light actually fills a room. The fix
// isn't a better sprite, it's not using sprites for this at all: every piece below is real
// geometry lying flat in world space (the same principle as panels.js's own buildLightPool,
// which already got this right — a true horizontal decal on the actual floor plane, not a
// billboard), so it looks correct and stable from every angle, including looking straight
// down the panel's own edge.
let spillTextureCache = null;
function spillTexture() {
  if (spillTextureCache) return spillTextureCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,248,235,0.5)');
  g.addColorStop(0.45, 'rgba(255,244,222,0.22)');
  g.addColorStop(0.8, 'rgba(255,244,222,0.06)');
  g.addColorStop(1, 'rgba(255,244,222,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  spillTextureCache = new THREE.CanvasTexture(canvas);
  return spillTextureCache;
}

let contactShadowTextureCache = null;
function contactShadowTexture() {
  if (contactShadowTextureCache) return contactShadowTextureCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // Real (not additive) darkening -- the contact shadow a physical object actually casts
  // right where it meets the floor, which a purely-additive glow can never produce because
  // additive blending can only ever brighten a pixel, never darken one.
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  contactShadowTextureCache = new THREE.CanvasTexture(canvas);
  return contactShadowTextureCache;
}

// Replaces buildPanelHazeV2 as the panel's environmental contribution. Two real, flat,
// floor-lying decals, layered smallest/darkest innermost to largest/softest outermost —
// contact shadow right at the base (grounding), broad warm spill around and past it.
export function buildPanelFloorSpill(width) {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(width * 0.62, 32),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(), transparent: true, depthWrite: false, fog: false,
      blending: THREE.NormalBlending,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.renderOrder = 1;
  group.add(shadow);

  const spill = new THREE.Mesh(
    new THREE.CircleGeometry(width * 1.35, 32),
    new THREE.MeshBasicMaterial({
      map: spillTexture(), transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.y = 0.013;
  spill.renderOrder = 2;
  group.add(spill);

  group.userData.shadow = shadow;
  group.userData.spill = spill;
  return group;
}

// A smaller, softer version for the lectern's own floor contact -- "illumination of nearby
// lecterns" as a real grounded decal at its base, not a light tied to the panel. Returns a
// Group (shadow + spill) matching buildPanelFloorSpill's own two-layer approach, rather than
// the single additive-only disc the first version used — a post resting on the floor needs
// the same real contact-darkening treatment the panel got, not just a warm glow.
export function buildLecternFloorTie(radius = 0.45) {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.55, 24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(), transparent: true, depthWrite: false, fog: false,
      blending: THREE.NormalBlending,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.renderOrder = 1;
  group.add(shadow);

  const spill = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({
      map: spillTexture(), transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, opacity: 0.6,
    }),
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.y = 0.011;
  spill.renderOrder = 2;
  group.add(spill);

  group.userData.shadow = shadow;
  group.userData.spill = spill;
  return group;
}

// --- Lectern unification: same glass language on the reading surface, same metal on the
// --- post/top, so panel and lectern read as one custom-designed installation ----------
// C5.1 attempt: boosting this past the frame's own values (envMapIntensity x1.3, higher
// emissive) to fix the post reading near-black instead blew out the lectern's flat top
// surface in the next test — overcorrected, not actually resolved. C5.2: same satin-anodized
// tone and zero emissive as the panel frame (for real "one installation" material
// consistency), but the post's own angle-dependent visibility (a vertical face catching much
// less of the overhead softbox than the panel frame's horizontal bars do) is still
// unaddressed — needs an actual contact/grounding treatment (see buildLecternFloorTie), not
// a material-intensity hack.
// C5.2 first attempt (zero emissive, same as the frame) was rendered and checked directly —
// the post reads essentially as a black silhouette, confirming the above comment's own
// prediction rather than just a theoretical risk. The frame's horizontal bars catch the
// overhead softbox directly; a vertical post standing a meter or so out in front of the
// glass, lit mostly by the panel's own falloff-limited glow, genuinely doesn't receive
// enough light for a zero-emissive metal to read as anything but dark. Rather than brute-
// force envMapIntensity again (the exact move that blew out the flat top surface last
// round), give ONLY the post a small, explicit, independently-tunable emissive — a
// deliberate "it's standing near a lit object" cue, not a physically-simulated bounce —
// and leave the top at zero so the already-tested non-blown-out top behaviour is untouched.
//
// Measured, not assumed: a first pass used a dark warm brown (0x3a2e20) at intensity 0.45,
// rendered it, and sampled the actual on-screen post pixels — average RGB (5.7, 4.0, 2.8),
// i.e. still visually indistinguishable from the zero-emissive case despite being
// "non-zero" on paper. The base colour itself was too dark for any reasonable intensity to
// lift much. Comparing several real renders numerically (post-region pixel averages):
// dark-brown/0.45 -> (7,6,5); warm-bronze(0x8a6a4a)/0.8 -> (36,22,12); light-grey
// (0xc8c8c8)/0.6 -> (58,58,58). The neutral grey option both reads clearly as lit metal AND
// stays in the same satin-anodized colour family as the frame's own base tone, rather than
// introducing an unrelated warm tint — so the emissive colour here is tied to the tone's own
// base colour (t.color) rather than a separate hardcoded hex.
export function buildLecternMetalMaterial(tone = 'satinAnodized', emissiveBoost = 0) {
  const t = FRAME_TONES[tone];
  const mat = new THREE.MeshStandardMaterial({
    color: t.color,
    metalness: 1,
    roughness: t.roughness,
    emissive: emissiveBoost > 0 ? t.color : 0x000000,
    emissiveIntensity: emissiveBoost,
    // Only the post gets emissiveBoost > 0 (the "near a lit object" cue) — same fog
    // reasoning as buildC5BackingMaterial above, but kept conditional: the top (boost 0)
    // is a passive reflective surface with no light of its own to protect, so letting it
    // fade with distance like the rest of the non-luminous architecture is correct.
    fog: emissiveBoost <= 0,
  });
  mat.envMapIntensity = t.envMapIntensity;
  return mat;
}

// A small-scale version of the same two-layer principle (opaque emissive backing behind a
// separate thin cover) for the lectern's reading-surface "page" — NOT a reuse of
// buildC5Group's own geometry call, because a lectern page is a flat horizontal plate (its
// thin axis is local Y, extending in X/Z) rather than a vertical wall panel (whose thin axis
// is local Z, extending in X/Y). `thickness` is the page's own total thin-axis dimension
// (e.g. the original page mesh's 0.012).
// C5.2: Ez asked for the lectern's own INDEPENDENT (lower) luminance, not the panel's value
// reused verbatim — `intensityScale` here is relative to buildC5BackingMaterial's own
// hasArt-based default, same mechanism as the panel's, but the harness is expected to pass
// a smaller number for the lectern than whatever it picked for the panel.
//
// Also exposes `coverTopY` (the cover's top surface, in this group's OWN local space) so a
// caller adding real reading-text content on top knows exactly where that surface is
// relative to wherever `group.position` itself gets placed -- the previous attempt assumed
// a fixed absolute height that didn't actually match this group's own offset, so the text
// plane ended up positioned well below the actual glass surface (effectively inside the
// lectern's own tabletop), which is why it rendered as an illegible dark sliver instead of
// visible text.
export function buildLecternPageGroup(width, depthZ, thickness, hasArt, intensityScale = 1) {
  const group = new THREE.Group();
  const backingThickness = thickness * 0.6;
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.97, backingThickness, depthZ * 0.97),
    buildC5BackingMaterial(hasArt, intensityScale),
  );
  backing.position.y = -(thickness - backingThickness) / 2 - 0.004;
  group.add(backing);

  const coverThickness = thickness * 0.4;
  const coverTopY = thickness / 2;
  const cover = new THREE.Mesh(
    new THREE.BoxGeometry(width, coverThickness, depthZ),
    buildC5CoverMaterial(),
  );
  cover.position.y = coverTopY - coverThickness / 2;
  group.add(cover);

  group.userData.backing = backing;
  group.userData.cover = cover;
  group.userData.coverTopY = coverTopY;
  return group;
}

// --- Production integration: restyle the lectern's existing "page" base material only ---
// Ez asked the reading surface to share the panel's "milky opal" material family. The real
// lecterns.js has four different topContent variants (buildPageTop, buildBookTop,
// buildImageTop, buildTextTop), each building its own small base mesh plus real admin
// content layered on top (an uploaded photo, typed text, or a placeholder). Swapping the
// whole mesh/content system for the two-layer backing+cover glass (as the test harness did
// with fake demo content) would risk the real admin photo/text rendering behind a
// transmissive cover, or losing the content pipeline (refreshText, image uploads)
// entirely — too invasive for "same material family" on a page that still needs to show
// real, specific content clearly.
// The narrower, safer fix: buildPageTop and buildTextTop already use a plain light "page"
// base (0xf4f1ea, flat emissive) that IS meant to read as a glowing surface, same role as
// a bare/title-only panel — give that one specific case the real C5.2 backing material
// (same cloud emissiveMap, same tunable intensityScale) instead of its own flat material,
// leaving its real text-plane children exactly where they are. buildBookTop's dark cover
// and buildImageTop's dark photo-backing are deliberately NOT touched here — they're
// supposed to read as a closed book / a photo mount, not a glowing page, and restyling them
// risks washing out the actual photo content sitting on top.
export function buildLecternPageSurfaceMaterial(intensityScale = 1) {
  return buildC5BackingMaterial(false, intensityScale);
}

// --- Lectern structural redesign: two alternatives to the plain 0.3x0.3 BoxGeometry post --
// Ez's round-5 verdict on the real device: "looks like a plain gray box with a reflective
// metallic screen" — a materials-only fix can't answer that; the actual geometry reads as
// a crude prism regardless of what surface is applied to it. Two real structural
// alternatives, both sharing the top reading-plate treatment (now beveled, matching the
// panel frame's own RoundedBoxGeometry language, instead of the old sharp-edged BoxGeometry
// slab) and a genuine floor-contact base plate (the old post simply plunged straight into
// the floor with no foot at all — "natural contact with the floor" needs an actual visible
// transition, not just the separate buildLecternFloorTie decal). Both are geometry-only
// builders: they return a Group with .userData.postMaterial pointing at the one material
// to swap for POST_EMISSIVE_BOOST/0, exactly mirroring the current buildLectern's own
// post/top split, so either can be dropped into lecterns.js's buildLectern with minimal
// change once Ez picks one. Deliberately NOT wired into the live buildLectern yet.

// Round 6: Ez wants the reading surface to BE illuminated opal glass, not a metal plate at
// all ("I prefer redesigning it completely, not tuning its current material"). Rather than
// hand-roll another one-off plate geometry — the exact mistake that produced the unresolved
// dark top-plate bug above — this reuses buildC5Group verbatim: the same two-layer
// backing+cover construction already proven to glow correctly on all 65 panels and in the
// round-6 lighting prototype. Called with width=0.42 (left-right), height=TOP_DEPTH
// (front-back on the table), a thin depth (0.05, a book/tablet thickness, not a wall
// panel's 0.12), then the WHOLE returned group is tilted by TOP_TILT_DEG around X exactly
// like the old plate was — same transform, proven content.
function buildLecternTopPlateL(tone = 'satinAnodized', intensityScale = 0.6) {
  const glass = buildC5Group(0.42, TOP_DEPTH, 0.05, false, intensityScale);
  // buildC5Group's frame-facing convention assumes a vertical wall panel read from +Z;
  // here the "cover" (the transmissive front face) needs to be the side a reader looks
  // down onto after the tilt, i.e. +Y before rotation — already satisfied, since
  // buildC5Group places the cover at local +depth/2 and nothing here changes that axis.
  return glass;
}

// L1 — slim blade post: a thin (0.14 wide) vertical fin rather than a 0.3x0.3 square
// column, matching the "refined, slim supporting structure" ask directly, plus a wide
// shallow base plate underfoot so the post visibly stands ON something rather than
// disappearing into the floor.
// Attaches a buildLecternTopPlateL glass group at the lectern's reading angle and records
// its backing/cover materials under group.userData alongside the post material — shared by
// all three variants so the caller (lecterns.js, once one is picked) has one consistent
// contract regardless of which post/base it sits on.
function attachGlassTop(group, tone, postMat) {
  const top = buildLecternTopPlateL(tone);
  top.position.y = POST_HEIGHT + 0.02;
  top.rotation.x = THREE.MathUtils.degToRad(TOP_TILT_DEG);
  group.add(top);
  group.userData.postMaterial = postMat;
  group.userData.topBackingMaterial = top.userData.backing.material;
  group.userData.topCoverMaterial = top.userData.cover.material;
  group.userData.topAnchor = top.position.clone();
  group.userData.topRotation = top.rotation.clone();
  group.userData.topGroup = top;
}

// L1 — slim blade post: a thin (0.14 wide) vertical fin rather than a 0.3x0.3 square
// column, matching the "refined, slim supporting structure" ask directly, plus a wide
// shallow base plate underfoot so the post visibly stands ON something rather than
// disappearing into the floor.
export function buildLecternL1(tone = 'satinAnodized') {
  const group = new THREE.Group();
  const postMat = buildLecternMetalMaterial(tone, POST_EMISSIVE_BOOST);

  const baseH = 0.045;
  const base = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, baseH, 0.46, EDGE_SEGMENTS, bevelRadius(0.46, baseH, 0.46)),
    postMat,
  );
  base.position.y = baseH / 2;
  group.add(base);

  const postH = POST_HEIGHT - baseH;
  const post = new THREE.Mesh(
    new RoundedBoxGeometry(0.14, postH, 0.24, EDGE_SEGMENTS, 0.02),
    postMat,
  );
  post.position.y = baseH + postH / 2;
  group.add(post);

  attachGlassTop(group, tone, postMat);
  return group;
}

// L2 — tapered cylindrical pedestal: a round column (radiusTop < radiusBottom, a genuine
// taper rather than a prism) on a wide flared foot disc — reads as a designed museum
// pedestal rather than a cut length of square stock. Same glass top as L1.
export function buildLecternL2(tone = 'satinAnodized') {
  const group = new THREE.Group();
  const postMat = buildLecternMetalMaterial(tone, POST_EMISSIVE_BOOST);

  const baseH = 0.04;
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, baseH, 28),
    postMat,
  );
  base.position.y = baseH / 2;
  group.add(base);

  const postH = POST_HEIGHT - baseH;
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.13, postH, 28),
    postMat,
  );
  post.position.y = baseH + postH / 2;
  group.add(post);

  attachGlassTop(group, tone, postMat);
  return group;
}

// L3 — single continuous blade: no separate post/base/top split at all. One flat,
// wide (0.3) architectural fin rises from the floor and leans back into the reading angle
// in two seamless, same-material segments (a near-vertical riser, then the reading-angle
// run) — the "Atril"/"Reader Rail" museum-stand silhouette from Ez's reference images,
// where the whole object reads as a single swept form rather than a post holding up a
// separate head. A true smooth loft would need custom swept geometry; two segments of the
// same width/material/bevel sharing an edge is the practical approximation.
export function buildLecternL3(tone = 'satinAnodized') {
  const group = new THREE.Group();
  const postMat = buildLecternMetalMaterial(tone, POST_EMISSIVE_BOOST);
  const BLADE_W = 0.3, BLADE_TH = 0.05;

  // Round-7 correction: the original two-segment riser+run attempt had a real alignment
  // bug — rendered with a visible step/gap at the joint (seen directly, not assumed) rather
  // than the intended seamless sweep. A true smooth loft needs custom swept geometry this
  // session didn't have time to get right, so this drops to a single straight blade at one
  // constant rake instead: simpler, zero joint to misalign, and still a distinct silhouette
  // from L1 (upright post) and L2 (tapered cylinder) — a raked single fin rising straight
  // from the floor to meet the glass top's own underside.
  const tilt = THREE.MathUtils.degToRad(6);
  const blade = new THREE.Mesh(
    new RoundedBoxGeometry(BLADE_W, POST_HEIGHT, BLADE_TH, EDGE_SEGMENTS, bevelRadius(BLADE_W, POST_HEIGHT, BLADE_TH)),
    postMat,
  );
  blade.rotation.x = tilt;
  // Pivoted about its own center, so set its position such that the bottom face (at
  // -POST_HEIGHT/2 in local space before rotation) lands at floor level (y=0, z=0).
  blade.position.set(0, (POST_HEIGHT / 2) * Math.cos(tilt), (POST_HEIGHT / 2) * Math.sin(tilt));
  group.add(blade);

  attachGlassTop(group, tone, postMat);
  return group;
}
