import * as THREE from 'three';

// Dedicated reflection environment for the EXPERIMENTAL display-panel materials
// (panelMaterialExperiments.js) — deliberately separate from both galleryEnv.js (the
// gallery's own soft/abstract backdrop, used by the current/production panel material)
// and studioEnv.js (the logo's rainbow chrome HDRI). Per external review: the panels want
// their own purpose-built studio lighting, not a borrowed environment, and changing this
// file touches nothing else — the visible sky/dome and the logo's own environment are
// untouched.
//
// Built from an actual 3D scene of softbox-shaped emissive meshes (PMREMGenerator.fromScene),
// not a flat painted canvas: real meshes at real distances/sizes give a reflection genuine
// parallax and a soft natural falloff at each softbox's own edge, the way an actual photo
// studio's reflections look in product glass — a flat equirect texture (the technique used
// for the gallery/logo environments above) can't reproduce that depth cue.
function buildStudioScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030304);

  function softbox(w, h, color, intensity, position, lookAtTarget) {
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...position);
    mesh.lookAt(...lookAtTarget);
    // MeshBasicMaterial has no real "intensity" — baking brightness in via the color
    // itself (values over 1.0 survive PMREM's HDR capture) is what actually lets this
    // read as a true light source instead of a plain grey card.
    mesh.material.color.multiplyScalar(intensity);
    scene.add(mesh);
    return mesh;
  }

  // Large overhead softbox — the dominant, broad top light a real glass/acrylic product
  // shot is built around.
  softbox(3.2, 1.8, 0xfff6ec, 2.4, [0, 4, 0], [0, 0, 0]);

  // Tall vertical strip lights on both sides — these are what put a long, continuous
  // polished-edge highlight down a flat panel's face as it turns, rather than a single
  // round hotspot.
  softbox(0.6, 3.4, 0xeaf2ff, 1.6, [-3.4, 1, 1.2], [0, 1, 0]);
  softbox(0.6, 3.4, 0xfff1e0, 1.3, [3.4, 1, 0.8], [0, 1, 0]);

  // Low rim/back strip — separates the panel's silhouette from the dark backdrop and
  // gives the rounded edge geometry something to catch along its back face.
  softbox(2.6, 0.3, 0xffffff, 1.1, [0, 0.4, -3.2], [0, 1, 0]);

  // Dim, cool floor bounce so the underside of a rounded edge isn't pure black — real
  // studio floors always return a little light upward.
  softbox(3, 3, 0x1a2230, 0.35, [0, -2.5, 0], [0, 0, 0]);

  return scene;
}

export function createPanelStudioEnvMap(renderer) {
  const scene = buildStudioScene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(scene, 0.04).texture;
  pmrem.dispose();
  scene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  return envMap;
}
