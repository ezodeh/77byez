import * as THREE from 'three';

// Sized to clear the whole floor footprint (HALL_W×HALL_D = 84×62, see floor.js) with
// margin, while sitting well inside the star layers (radius 100+, see stars.js) and the
// sky texture sphere (radius 300) — the gallery lives inside this shell, and the existing
// starfield/nebula sky is what it looks out onto.
const DOME_RADIUS = 65;
const DETAIL = 3;

// A plain glass shell enclosing the whole gallery — no visible facet lines, just a faint
// transparent surface with an iridescent sheen, so it reads as "there's glass between you
// and space" without drawing attention to itself as a structure. No `transmission`:
// verified elsewhere in this app (see logo.js) that it renders fully opaque through this
// project's multisampled EffectComposer target, so the "seeing space through glass" read
// comes from plain alpha transparency plus reflective/iridescent sheen instead, the same
// technique the logo's own glass shell uses.
export function createDome(envMap) {
  const group = new THREE.Group();
  group.name = 'dome';

  const geo = new THREE.IcosahedronGeometry(DOME_RADIUS, DETAIL);

  const glass = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeaff,
      metalness: 0,
      roughness: 0.1,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
      // BackSide: we stand inside this shell, looking at its inner face.
      side: THREE.BackSide,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      iridescence: 0.4,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [250, 450],
      envMap: envMap || null,
      envMapIntensity: 1.0,
      fog: false, // it's the backdrop architecture, not an object sitting in the hall's air
    }),
  );
  group.add(glass);

  return { group, glass, radius: DOME_RADIUS };
}
