import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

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
export function buildOptionCBodyMaterial(hasArt) {
  return new THREE.MeshPhysicalMaterial({
    // A true milky/opal white, not Option B2's pearl-with-a-pinkish-cast or Option A's
    // cool blue-grey — this IS the lightbox's own colour, not a tint on a reflection.
    color: 0xf6f3ec,
    metalness: 0,
    transmission: 0,
    transparent: false,
    opacity: 1,
    roughness: 0.55,
    ior: 1.45,
    // Restrained, physically responsive satin sheen — present, not dominant.
    clearcoat: 0.6,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.55,
    // The dominant signal: close to the base colour so the "glow" doesn't read as a
    // different colour laid over the surface, intensity high enough to wash out the
    // scene-light-driven gradient, tuned to stay just under the bloom threshold (0.85)
    // for a soft glow rather than a blown-out hotspot.
    emissive: 0xf6f0e2,
    emissiveIntensity: hasArt ? 0.55 : 0.78,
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
