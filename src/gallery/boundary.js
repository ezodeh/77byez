import * as THREE from 'three';

const BOUNDARY_A = 29; // hall ~60m wide -> soft ellipse half-extent x
const BOUNDARY_B = 19; // hall ~40m deep -> soft ellipse half-extent z
const BOUNDARY_SOFTZONE = 2;

function ellipseBoundaryRadius(x, z) {
  const angle = Math.atan2(x, z);
  const c = Math.cos(angle), s = Math.sin(angle);
  return 1 / Math.sqrt((c * c) / (BOUNDARY_A * BOUNDARY_A) + (s * s) / (BOUNDARY_B * BOUNDARY_B));
}

// If this step carried the camera further from center within the last 2m of the hall's
// soft edge, pull back the outward part of the displacement — damps to zero at the
// boundary, no hard wall snap. Mutates camera.position in place.
export function applySoftBoundary(camera, posBefore) {
  const pos = camera.position;
  const rBefore = Math.hypot(posBefore.x, posBefore.z);
  const rAfter = Math.hypot(pos.x, pos.z);
  if (rAfter <= rBefore || rAfter < 0.001) return;

  const boundaryR = ellipseBoundaryRadius(pos.x, pos.z);
  const distToEdge = boundaryR - rAfter;
  if (distToEdge >= BOUNDARY_SOFTZONE) return;

  const damp = THREE.MathUtils.clamp(distToEdge / BOUNDARY_SOFTZONE, 0, 1);
  const outwardStep = (rAfter - rBefore) * (1 - damp);
  pos.x -= (pos.x / rAfter) * outwardStep;
  pos.z -= (pos.z / rAfter) * outwardStep;
}