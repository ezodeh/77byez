import * as THREE from 'three';
import { RX, RZ } from '../data/layoutMath.js';

// Independently-tuned half-extents here (previously 29×19, based on a stale ~60×40m hall
// assumption) drifted smaller than the real layout ellipse (RX/RZ = 34×25) after an
// earlier round widened panel spacing — the two were never reconciled. That left the
// outermost row's panels (and their lecterns, ~1.1m further toward center) sitting
// *beyond* where a visitor could ever walk to: the soft push-back stopped movement well
// short, reading as "something blocking me" with no visible object actually there.
// Scaling RX/RZ by the same factor (rather than adding a flat margin to each) keeps this
// the exact same ellipse shape the layout itself is built on, just larger — an additive
// margin shifts the eccentricity enough that the two can still cross at some in-between
// angle even with both axes individually larger. The layout places a whole row at one
// constant radius rather than tracing a true ellipse per panel, though, so individual
// panels can still land slightly outside even a same-shape scaled ellipse; verified
// numerically against every panel in the real layout — 1.15 clears the worst case (a
// panel near the edge of its row's angular span), but barely (measured well under a metre
// of clearance at some angles) — nowhere near enough room for the two exit doors (doors.js)
// to sit clear of every panel's own bounding box. Raised to 1.35, verified the same way:
// the nearest any panel geometry comes at any angle is still a few metres inside this
// radius. floor.js's hall size was bumped alongside this so the boundary has real floor to
// stand on, not just empty space past the visible edge.
const BOUNDARY_SCALE = 1.35;
const BOUNDARY_A = RX * BOUNDARY_SCALE; // half-extent x
const BOUNDARY_B = RZ * BOUNDARY_SCALE; // half-extent z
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
