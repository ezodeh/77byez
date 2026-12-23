import * as THREE from 'three';

const DOME_RADIUS = 300;
const STAR_MAX_PHI = THREE.MathUtils.degToRad(78); // stars stay in the upper sky, not down at the horizon

// --- procedural equirectangular dome texture: Milky Way band + background nebula tint + fine star grain ---
function buildDomeTexture() {
  const w = 2048, h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // soft background nebula wash (very low opacity, matches dispersion palette) — kept high
  // in the texture (small y = near the sphere's zenith) so it reads as sky overhead rather
  // than a wash hugging the horizon all around the hall.
  const nebulaSpots = [
    { x: 0.28, y: 0.20, r: 0.26, c: '109,94,240' },
    { x: 0.68, y: 0.12, r: 0.22, c: '34,211,238' },
    { x: 0.82, y: 0.30, r: 0.20, c: '232,121,249' },
    // Centered lower in the texture (larger y = nearer the horizon band the fixed preview
    // camera actually frames) so there's a rich wash of color directly ahead, not only up
    // near the zenith where the hero shot's limited pitch range rarely reaches.
    { x: 0.48, y: 0.42, r: 0.3, c: '99,179,237' },
  ];
  for (const n of nebulaSpots) {
    const g = ctx.createRadialGradient(n.x*w, n.y*h, 0, n.x*w, n.y*h, n.r*w);
    g.addColorStop(0, `rgba(${n.c},0.22)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Milky Way diagonal band — placed well up toward the zenith rather than at the horizon,
  // so it reads as an overhead sky feature instead of a band wrapping the whole hall.
  ctx.save();
  ctx.translate(w * 0.5, h * 0.24);
  ctx.rotate(-0.36);
  const bandLen = w * 1.3, bandWidth = h * 0.34;
  const band = ctx.createLinearGradient(0, -bandWidth/2, 0, bandWidth/2);
  band.addColorStop(0, 'rgba(20,20,40,0)');
  band.addColorStop(0.5, 'rgba(109,94,240,0.3)');
  band.addColorStop(0.5, 'rgba(150,170,255,0.26)');
  band.addColorStop(1, 'rgba(20,20,40,0)');
  ctx.fillStyle = band;
  ctx.fillRect(-bandLen/2, -bandWidth/2, bandLen, bandWidth);

  // dense fine grain within the band
  for (let i = 0; i < 9000; i++) {
    const bx = (Math.random() - 0.5) * bandLen;
    const by = (Math.random() - 0.5) * bandWidth * (0.35 + 0.5 * Math.random());
    const falloff = 1 - Math.abs(by) / (bandWidth / 2);
    if (Math.random() > falloff * 0.9 + 0.05) continue;
    const size = Math.random() * 1.1 + 0.15;
    const alpha = (0.15 + Math.random() * 0.5) * falloff;
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.fillRect(bx, by, size, size);
  }
  ctx.restore();

  // sparse base grain across the whole dome
  for (let i = 0; i < 2500; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    const size = Math.random() * 0.9 + 0.2;
    ctx.fillStyle = `rgba(255,255,255,${(Math.random()*0.35+0.05).toFixed(3)})`;
    ctx.fillRect(x, y, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildDome() {
  const geo = new THREE.SphereGeometry(DOME_RADIUS, 48, 32);
  const mat = new THREE.MeshBasicMaterial({
    map: buildDomeTexture(),
    side: THREE.BackSide,
    fog: false,
    toneMapped: false,
  });
  return new THREE.Mesh(geo, mat);
}

// --- twinkling star point layers ---
const STAR_VERT = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aBrightness;
  varying float vPhase;
  varying float vSpeed;
  varying float vBrightness;
  uniform float uPixelRatio;
  void main() {
    vPhase = aPhase;
    vSpeed = aSpeed;
    vBrightness = aBrightness;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aSize * uPixelRatio * (280.0 / -mvPosition.z);
  }
`;
const STAR_FRAG = /* glsl */`
  uniform float uTime;
  varying float vPhase;
  varying float vSpeed;
  varying float vBrightness;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    float core = smoothstep(1.0, 0.0, d);
    core = pow(core, 2.2);
    float twinkle = 0.72 + 0.28 * sin(uTime * vSpeed + vPhase);
    float alpha = core * vBrightness * twinkle;
    gl_FragColor = vec4(vec3(1.0), alpha);
  }
`;

function buildStarLayer({ count, radiusMin, radiusMax, sizeMin, sizeMax, brightMin, brightMax, speedMin, speedMax }, uniforms) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const brights = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const r = radiusMin + Math.random() * (radiusMax - radiusMin);
    const theta = Math.random() * Math.PI * 2;
    // phi is measured from the zenith (straight up). Biasing it toward 0 with a power
    // curve, and capping it well short of the horizon, keeps stars overhead like a real
    // night sky instead of a wall of dots wrapping the whole hall at eye level.
    const phi = Math.pow(Math.random(), 2.2) * STAR_MAX_PHI;
    positions[i*3]   = r * Math.sin(phi) * Math.cos(theta);
    positions[i*3+1] = r * Math.cos(phi);
    positions[i*3+2] = r * Math.sin(phi) * Math.sin(theta);
    sizes[i] = THREE.MathUtils.randFloat(sizeMin, sizeMax);
    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = THREE.MathUtils.randFloat(speedMin, speedMax);
    brights[i] = THREE.MathUtils.randFloat(brightMin, brightMax);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aBrightness', new THREE.BufferAttribute(brights, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  return new THREE.Points(geo, mat);
}

function buildMoon() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.shadowColor = 'rgba(230,235,255,0.9)';
  ctx.shadowBlur = size * 0.18;
  ctx.fillStyle = '#eef1fb';
  ctx.beginPath();
  ctx.arc(size*0.5, size*0.5, size*0.28, 0, Math.PI*2);
  ctx.fill();
  ctx.restore();

  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(size*0.5 + size*0.11, size*0.5 - size*0.04, size*0.24, 0, Math.PI*2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  // faint outer halo
  const halo = ctx.createRadialGradient(size*0.5, size*0.5, size*0.2, size*0.5, size*0.5, size*0.5);
  halo.addColorStop(0, 'rgba(220,230,255,0.16)');
  halo.addColorStop(1, 'rgba(220,230,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(26, 26, 1);
  // High overhead (~60° elevation) rather than low near the horizon, to match a real
  // night sky feel instead of looking like it's sitting just above the hall's walls.
  sprite.position.set(-40, 186, -100);
  return sprite;
}

export function buildNebulaWisp(color, scale) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
  g.addColorStop(0, `rgba(${color},0.5)`);
  g.addColorStop(0.5, `rgba(${color},0.18)`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.26,
    fog: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

class ShootingStars {
  constructor(group) {
    this.group = group;
    this.active = [];
    this.nextAt = this._randomDelay();
    this.elapsed = 0;
  }

  _randomDelay() {
    return THREE.MathUtils.randFloat(20, 40);
  }

  _spawn() {
    const start = new THREE.Vector3(
      THREE.MathUtils.randFloatSpread(200),
      THREE.MathUtils.randFloat(60, 140),
      THREE.MathUtils.randFloatSpread(200) - 60
    );
    const dir = new THREE.Vector3(THREE.MathUtils.randFloatSpread(1), -0.4 - Math.random()*0.3, THREE.MathUtils.randFloatSpread(1)).normalize();
    const length = THREE.MathUtils.randFloat(14, 24);
    const end = start.clone().addScaledVector(dir, length);

    const positions = new Float32Array([start.x, start.y, start.z, end.x, end.y, end.z]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, toneMapped: false });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);
    this.active.push({ line, life: 0, duration: THREE.MathUtils.randFloat(0.5, 0.9) });
  }

  update(dt) {
    this.elapsed += dt;
    if (this.elapsed >= this.nextAt) {
      this.elapsed = 0;
      this.nextAt = this._randomDelay();
      this._spawn();
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i];
      s.life += dt;
      const t = s.life / s.duration;
      s.line.material.opacity = t < 0.5 ? t * 2 : (1 - t) * 2;
      if (t >= 1) {
        this.group.remove(s.line);
        s.line.geometry.dispose();
        s.line.material.dispose();
        this.active.splice(i, 1);
      }
    }
  }
}

export class Sky {
  constructor(starCounts = [3500, 2500, 1500]) {
    this.group = new THREE.Group();
    this.group.name = 'sky';
    this.uniforms = { uTime: { value: 0 } };

    this.dome = buildDome();
    this.group.add(this.dome);

    this.layers = [
      buildStarLayer({ count: starCounts[0], radiusMin: 220, radiusMax: 280, sizeMin: 0.6, sizeMax: 1.6, brightMin: 0.25, brightMax: 0.6, speedMin: 0.3, speedMax: 0.9 }, this.uniforms),
      buildStarLayer({ count: starCounts[1], radiusMin: 160, radiusMax: 220, sizeMin: 1.0, sizeMax: 2.2, brightMin: 0.4, brightMax: 0.8, speedMin: 0.4, speedMax: 1.2 }, this.uniforms),
      buildStarLayer({ count: starCounts[2], radiusMin: 100, radiusMax: 160, sizeMin: 1.6, sizeMax: 3.2, brightMin: 0.55, brightMax: 1.0, speedMin: 0.5, speedMax: 1.6 }, this.uniforms),
    ];
    this.layers.forEach((l) => this.group.add(l));

    this.moon = buildMoon();
    this.group.add(this.moon);

    this.nebulaWisps = [
      buildNebulaWisp('109,94,240', 90),
      buildNebulaWisp('34,211,238', 70),
      buildNebulaWisp('232,121,249', 80),
    ];
    // Elevated above the horizon so the color wash reads as high atmosphere, not a ring of
    // haze sitting at the edge of the hall — but kept ahead of the origin (negative z, the
    // preview camera's forward direction) and within its narrow pitch range, rather than
    // scattered behind where the fixed hero shot never turns to see them.
    const wispPositions = [
      [70, 60, -130], [-85, 45, -160], [15, 75, -110],
    ];
    this.nebulaWisps.forEach((w, i) => {
      w.position.set(...wispPositions[i]);
      this.group.add(w);
    });

    this.shootingStars = new ShootingStars(this.group);
    this._driftSeed = this.nebulaWisps.map(() => Math.random() * Math.PI * 2);
  }

  update(dt, elapsed) {
    this.uniforms.uTime.value = elapsed;
    this.group.rotation.y += THREE.MathUtils.degToRad(0.1) * dt;
    this.shootingStars.update(dt);
    this.nebulaWisps.forEach((w, i) => {
      const seed = this._driftSeed[i];
      w.position.x += Math.sin(elapsed * 0.02 + seed) * 0.01;
      w.position.y += Math.cos(elapsed * 0.015 + seed) * 0.006;
    });
  }
}
