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
