import * as THREE from 'three';
import { ellipseRadiusAt } from '../data/layoutMath.js';

// Two exits at opposite far edges of the hall instead of a floating screen-space X button:
// pointer lock hides the real cursor whenever it's actually engaged, so a button only a
// mouse can reach was never reliably clickable while locked in the first place (see
// main.js/controls.js) — walking up to a door needs no cursor at all. ESC keeps working
// exactly as before; these are a second, discoverable way out that fits the first-person
// movement the visitor already has.
const DOOR_WIDTH = 1.1;
const DOOR_HEIGHT = 2.3;
const DOOR_THICKNESS = 0.09;
const FRAME_MARGIN = 0.12;
const TRIGGER_DISTANCE = 2.4;
const RESET_DISTANCE = TRIGGER_DISTANCE * 1.6;
const OPEN_ANGLE = Math.PI * 0.52;
const OPEN_DURATION = 0.5; // seconds for the swing itself
const EXIT_DELAY = 0.45; // seconds the visitor actually sees the door open before exiting

function buildEscLabelTexture() {
  const w = 256, h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(235,238,242,0.95)';
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ESC', w / 2, h / 2 + 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedEscTexture = null;
function escTexture() {
  if (!cachedEscTexture) cachedEscTexture = buildEscLabelTexture();
  return cachedEscTexture;
}

function buildDoor() {
  const group = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.55, metalness: 0.35 });
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(DOOR_WIDTH + FRAME_MARGIN * 2, DOOR_HEIGHT + FRAME_MARGIN * 2, DOOR_THICKNESS * 0.6),
    frameMat,
  );
  frame.position.set(0, (DOOR_HEIGHT + FRAME_MARGIN * 2) / 2, 0);
  group.add(frame);

  // Hinge at the door's own left edge (local +X runs toward the opening side) so the
  // panel swings like a real door instead of rotating around its own center.
  const hinge = new THREE.Group();
  hinge.position.set(-DOOR_WIDTH / 2, 0, 0);
  group.add(hinge);

  const doorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a0a0c,
    roughness: 0.35,
    metalness: 0.1,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
    envMapIntensity: 1.1,
  });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH, DOOR_HEIGHT, DOOR_THICKNESS), doorMat);
  panel.position.set(DOOR_WIDTH / 2, DOOR_HEIGHT / 2, 0);
  hinge.add(panel);

  // A pair of inset moulding rectangles — real door detail, not a flat painted slab.
  const mouldMat = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.6, metalness: 0.05 });
  [0.32, 0.68].forEach((fy) => {
    const mould = new THREE.Mesh(
      new THREE.BoxGeometry(DOOR_WIDTH * 0.72, DOOR_HEIGHT * 0.36, DOOR_THICKNESS * 1.04),
      mouldMat,
    );
    mould.position.set(DOOR_WIDTH / 2, DOOR_HEIGHT * fy, 0);
    hinge.add(mould);
  });

  // Handle and the "ESC" label both sit on the face that ends up pointing back toward the
  // hall's center after createDoors() orients the whole group with lookAt() — lookAt turns
  // local -Z toward the target, so the visitor-facing side here is the negative-Z face.
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3f, roughness: 0.3, metalness: 0.85 });
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.16, 4, 8), handleMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(DOOR_WIDTH - 0.14, DOOR_HEIGHT * 0.5, -DOOR_THICKNESS * 0.75);
  hinge.add(handle);

  const labelMat = new THREE.MeshBasicMaterial({ map: escTexture(), transparent: true });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), labelMat);
  label.position.set(DOOR_WIDTH / 2, DOOR_HEIGHT * 0.86, -(DOOR_THICKNESS / 2 + 0.005));
  label.rotation.y = Math.PI;
  hinge.add(label);

  group.userData.hinge = hinge;
  group.userData.opening = false;
  group.userData.openProgress = 0;
  group.userData.exitTimer = 0;
  group.userData.triggered = false;
  return group;
}

// Two opposite far points on the hall's own boundary ellipse (layoutMath.js) — same shape
// the panel layout and the movement boundary already agree on, just at its edge instead of
// a row radius, so the doors sit right at the far walls rather than floating mid-floor.
const DOOR_ANGLES = [Math.PI * 0.25, Math.PI * 1.25];

export function createDoors() {
  const group = new THREE.Group();
  group.name = 'doors';
  const doors = [];

  DOOR_ANGLES.forEach((angle) => {
    // ellipseRadiusAt(angle) is the same ellipse the panel layout's own outermost row sits
    // directly on — but panels have real width/depth, so individual ones reach measurably
    // further out than that nominal row radius (confirmed against the real layout: under a
    // metre of clearance remained even at 1.15x). 1.25 was verified clear of every panel's
    // own bounding box by a few metres at both door angles; boundary.js's walkable radius
    // was raised to 1.35 of the same ellipse specifically so a visitor can walk right up to
    // and through a door at this radius before the soft boundary meaningfully resists them.
    const r = ellipseRadiusAt(angle) * 1.25;
    const door = buildDoor();
    door.position.set(Math.sin(angle) * r, 0, Math.cos(angle) * r);
    door.lookAt(0, 0, 0);
    group.add(door);
    doors.push(door);
  });

  return { group, doors };
}

// Called every frame while immersive. onExit fires once, a short beat after the swing
// starts — enough that the visitor actually sees the door open in front of them instead
// of being cut straight back to the landing view.
export function updateDoors(doors, dt, cameraPos, onExit) {
  doors.forEach((door) => {
    const dist = door.position.distanceTo(cameraPos);
    const ud = door.userData;

    if (dist < TRIGGER_DISTANCE && !ud.triggered) {
      ud.triggered = true;
      ud.opening = true;
      ud.exitTimer = EXIT_DELAY;
    } else if (dist > RESET_DISTANCE) {
      ud.triggered = false;
    }

    if (ud.exitTimer > 0) {
      ud.exitTimer -= dt;
      if (ud.exitTimer <= 0) onExit();
    }

    const target = ud.opening ? 1 : 0;
    ud.openProgress += (target - ud.openProgress) * Math.min(1, dt / OPEN_DURATION);
    ud.hinge.rotation.y = ud.openProgress * OPEN_ANGLE;
  });
}

// Swings every door shut and clears its trigger state — call once on exiting immersive so
// each is closed and ready again next time it's approached.
export function resetDoors(doors) {
  doors.forEach((door) => {
    door.userData.triggered = false;
    door.userData.opening = false;
    door.userData.openProgress = 0;
    door.userData.exitTimer = 0;
    door.userData.hinge.rotation.y = 0;
  });
}
