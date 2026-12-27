import * as THREE from 'three';
import { buildPanel } from './panels.js';
import { buildLectern } from './lecterns.js';
import { computeLayoutTransforms, widthForPanel, NARROW_WIDTH } from '../data/layoutMath.js';

// Turns the pure layout math (src/data/layoutMath.js — shared with the admin's bird's-eye
// layout editor) into actual positioned THREE.js objects: one group per panel, holding
// the panel's glass and its lectern.
export function buildLayout(panels, domains, panelEnv) {
  const root = new THREE.Group();
  root.name = 'gallery-layout';
  const lecternList = [];
  const panelMeshes = [];

  computeLayoutTransforms(panels, domains).forEach(({ panel, x, z, rotY }) => {
    const unit = new THREE.Group();
    unit.position.set(x, 0, z);
    unit.rotation.y = rotY;

    const panelMesh = buildPanel(panel, panelEnv);
    unit.add(panelMesh);

    // Lectern sits between the panel and the hall center — the natural approach path.
    // (Local +Z is toward the center after the unit's rotation, not -Z — verified
    // empirically; the old -Z value had every lectern sitting behind its panel from
    // the center, invisible on a normal approach, since the very first build.) Offset to
    // one side rather than dead-centered — centered, it stood directly in front of
    // whatever the admin placed on the glass, blocking the view of it on approach. Scaled
    // to the panel's own width (now that panels can range from ~1m to 6m wide via the
    // admin's custom glass size) rather than a fixed offset, which would push it too far
    // off a narrow panel or barely off-center on a wide one.
    const lectern = buildLectern(panel, panelEnv);
    const lecternOffset = Math.min(0.6, widthForPanel(panel) * (0.45 / NARROW_WIDTH));
    lectern.position.set(lecternOffset, 0, 1.1);
    unit.add(lectern);

    root.add(unit);
    panelMeshes.push(panelMesh);
    lecternList.push(lectern);
  });

  return { root, panelMeshes, lecterns: lecternList };
}
