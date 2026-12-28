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
// Was Math.PI * 0.52 (~94°, a full swing) — direct feedback: the door should only crack
// open a little when a visitor approaches, not swing wide, with a sliver of light showing
// at the gap (see the light-leak strip in buildDoor() below) while they decide yes/no.
const OPEN_ANGLE = Math.PI * 0.07;
const OPEN_DURATION = 0.5; // seconds for the swing itself
// Real-device desktop feedback: the sign sat too close to the first-person eye height
// (EYE_HEIGHT = 1.6, controls.js) and read as intersecting the normal straight-ahead
// walking sightline instead of clearly overhead. At the old 0.84 the sign's own bottom
// edge (DOOR_HEIGHT*0.84 - SIGN_H/2 ≈ 1.75) cleared eye height by only ~0.15m; raised to
// 0.95 that clearance is ~0.4m (bottom ≈ 2.0, top ≈ 2.37), while still staying under the
// frame's own top edge ((DOOR_HEIGHT + FRAME_MARGIN*2) ≈ 2.54) so it reads as mounted on
// the door's architecture, not floating free above it.
const SIGN_HEIGHT_FRAC = 0.95;
const EXIT_DELAY = 0.45; // seconds the visitor actually sees the door open before exiting

function roundedRectPath(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A plain white "ESC" label read as a sticker, not a sign. This bakes a backlit green
// EXIT placard instead — a rounded acrylic-plate silhouette with a glowing edge (the
// edge-lit-acrylic look real exit signs use) plus glowing lettering, all in one texture
// so the alpha channel can double as the plate's own cutout shape (see buildDoor: this
// drives both `map`, for alpha, and `emissiveMap`, for the glow itself).
function buildExitSignTexture() {
  const w = 512, h = 224;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const pad = 14, radius = 28;
  roundedRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, radius);
  const plateFill = ctx.createLinearGradient(0, pad, 0, h - pad);
  plateFill.addColorStop(0, 'rgba(70,255,160,0.10)');
  plateFill.addColorStop(1, 'rgba(70,255,160,0.04)');
  ctx.fillStyle = plateFill;
  ctx.fill();
  // Soft-edged border, stroked several times at falling opacity/rising width to fake a
  // glow baked directly into the texture — still reads as lit even on LOW tier, where the
  // real bloom pass (effects.js) is disabled.
  [[2, 0.95], [6, 0.5], [12, 0.22]].forEach(([lineWidth, alpha]) => {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = `rgba(70,255,150,${alpha})`;
    roundedRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.stroke();
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 112px Arial, system-ui, sans-serif';
  const cx = w / 2, cy = h / 2 + 4;
  ctx.shadowColor = 'rgba(80,255,160,0.95)';
  [26, 16, 8].forEach((blur) => {
    ctx.shadowBlur = blur;
    ctx.fillStyle = '#eafff2';
    ctx.fillText('EXIT', cx, cy);
  });
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eafff2';
  ctx.fillText('EXIT', cx, cy);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedExitTexture = null;
function exitSignTexture() {
  if (!cachedExitTexture) cachedExitTexture = buildExitSignTexture();
  return cachedExitTexture;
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

  // Handle sits on the face that ends up pointing back toward the hall's center after
  // createDoors() orients the whole group with lookAt().
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3f, roughness: 0.3, metalness: 0.85 });
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.16, 4, 8), handleMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(DOOR_WIDTH - 0.14, DOOR_HEIGHT * 0.5, -DOOR_THICKNESS * 0.75);
  hinge.add(handle);

  // color:0 + emissive/emissiveMap (not a plain unlit map) so the sign reads as its own
  // light source — genuinely bright enough to trip the bloom pass's threshold (0.85, see
  // effects.js) for a real glow halo, and immune to being tinted or washed out by whatever
  // gallery lighting happens to be nearby. The same texture doubles as `map` purely so its
  // alpha channel can cut the plate out to its rounded silhouette (emissiveMap ignores
  // alpha; a transparent base `map` is what Three.js actually keys opacity off of).
  // side:DoubleSide: a flat emissive plane is still a flat emissive plane — foreshortened
  // to nearly nothing once a visitor isn't standing close to dead-on to it, exactly like a
  // real sign flush with a door face would be. A visitor walking the gallery's own panel
  // rows, rather than straight down the radial line to a door, can end up well outside
  // that narrow cone with nothing readable to catch their eye at all (confirmed: at a 45°
  // approach the front sign and even most of the door itself compresses to a near-invisible
  // sliver). Double-siding this one at least removes the "wrong side" half of that problem.
  const exitTex = exitSignTexture();
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    roughness: 1,
    metalness: 0,
    map: exitTex,
    emissive: 0x3dffA0,
    emissiveMap: exitTex,
    emissiveIntensity: 2.4,
    transparent: true,
    side: THREE.DoubleSide,
  });
  // A screen recording from a real device walking toward this door showed it reading
  // backward ("TIXE") the whole approach. Raycasting from genuine hall-side approach
  // points (rendered and visually read, not inferred) found the real cause: this sign sat
  // on the far (void) side of the door, directly behind one of the door's own 0.79x0.83m
  // decorative inset panels — occluded from the hall from every realistic viewing angle,
  // whichever way rotation.y was set. Moved to the near/hall-facing side (positive z here,
  // confirmed clear of that inset via raycasting) and rotation.y re-derived empirically by
  // rendering from real hall-side positions until it read correctly there (0, not π, at
  // this position) on both doors.
  // Mounted on `group` (the door's static outer container), not `hinge` — direct feedback
  // was that the EXIT sign must never disappear in any state. These used to be children of
  // `hinge` and swing with the door; now that the door only ever cracks open slightly (see
  // OPEN_ANGLE above) that would barely have mattered, but keeping the signs on the part
  // that never rotates removes the question entirely. Positions are the same hinge-local
  // values from before, carried over to group space by undoing hinge's own -DOOR_WIDTH/2
  // offset (hinge had no rotation at the position these were originally placed at, so the
  // offset is a plain translation).
  const SIGN_W = 0.86, SIGN_H = 0.37;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, SIGN_H), labelMat);
  label.position.set(0, DOOR_HEIGHT * SIGN_HEIGHT_FRAC, DOOR_THICKNESS / 2 + 0.2);
  label.rotation.y = 0;
  group.add(label);

  // A second, identical sign mounted at 90° off the door's own edge — a real "flag" exit
  // sign projecting out from the frame rather than flush with the door, exactly so it stays
  // readable from along the hall (perpendicular to the door's face), not only from directly
  // in front of it. Shares the same material/texture; only its placement differs.
  const flagLabel = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, SIGN_H), labelMat);
  flagLabel.position.set(DOOR_WIDTH / 2 + FRAME_MARGIN + 0.2, DOOR_HEIGHT * SIGN_HEIGHT_FRAC, 0);
  flagLabel.rotation.y = -Math.PI / 2;
  group.add(flagLabel);

  // A thin, bright strip at the door panel's free edge (opposite the hinge pivot) — mounted
  // on `hinge` so it travels with the swing, unlike the signs above. Closed, it sits flush
  // against the frame opening and reads as a barely-there seam; even OPEN_ANGLE's small
  // crack turns it enough toward the hall to catch the eye as a sliver of light leaking
  // out, which is the actual cue (alongside the signs) that something is behind this door.
  const leakMat = new THREE.MeshBasicMaterial({ color: 0xfff6e0, toneMapped: false });
  const leak = new THREE.Mesh(new THREE.BoxGeometry(0.06, DOOR_HEIGHT * 0.94, DOOR_THICKNESS * 0.7), leakMat);
  leak.position.set(DOOR_WIDTH - 0.03, DOOR_HEIGHT / 2, 0);
  hinge.add(leak);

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
      // Was only clearing `triggered` — `opening` stayed true forever once a visitor had
      // triggered a door even once, so walking away without going through it (or without
      // confirming) left it standing open behind them for the rest of the visit instead of
      // swinging shut again.
      ud.triggered = false;
      ud.opening = false;
    }

    if (ud.exitTimer > 0) {
      ud.exitTimer -= dt;
      if (ud.exitTimer <= 0) onExit(door);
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
