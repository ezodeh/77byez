import * as THREE from 'three';

const STAR_MAX_PHI = THREE.MathUtils.degToRad(78); // stars stay in the upper sky, not down at the horizon

// --- dynamic particle star layers: small, organically drifting, camera-parallaxed ---
// Each point gets its own slow 3-axis wander (sine waves at three different, non-integer-
// ratio frequencies per axis so the path doesn't trace a simple circle/ellipse) on top of
// its base position, plus the existing per-point twinkle. aParallax scales how much this
// layer's whole group is nudged opposite the camera's drift from its start position — small
// for the farthest layer, larger for the nearest, so walking through the gallery gives a
// real sense of depth instead of the sky turning as one rigid, flat shell.
const STAR_VERT = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aBrightness;
  attribute vec3 aDriftFreq;
  attribute float aDriftAmp;
  varying float vPhase;
  varying float vSpeed;
  varying float vBrightness;
  uniform float uPixelRatio;
  uniform float uTime;
  void main() {
    vPhase = aPhase;
    vSpeed = aSpeed;
    vBrightness = aBrightness;
    vec3 drift = vec3(
      sin(uTime * aDriftFreq.x + aPhase),
      sin(uTime * aDriftFreq.y + aPhase * 1.7),
      sin(uTime * aDriftFreq.z + aPhase * 2.3)
    ) * aDriftAmp;
    vec4 mvPosition = modelViewMatrix * vec4(position + drift, 1.0);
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
    float twinkle = 0.88 + 0.12 * sin(uTime * vSpeed + vPhase);
    float alpha = core * vBrightness * twinkle;
    gl_FragColor = vec4(vec3(1.0), alpha);
  }
`;

function buildStarLayer({ count, radiusMin, radiusMax, sizeMin, sizeMax, brightMin, brightMax, speedMin, speedMax, driftAmpMin, driftAmpMax, driftFreqMin, driftFreqMax }, uniforms) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const brights = new Float32Array(count);
  const driftFreqs = new Float32Array(count * 3);
  const driftAmps = new Float32Array(count);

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
    driftFreqs[i*3]   = THREE.MathUtils.randFloat(driftFreqMin, driftFreqMax);
    driftFreqs[i*3+1] = THREE.MathUtils.randFloat(driftFreqMin, driftFreqMax);
    driftFreqs[i*3+2] = THREE.MathUtils.randFloat(driftFreqMin, driftFreqMax);
    driftAmps[i] = THREE.MathUtils.randFloat(driftAmpMin, driftAmpMax);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aBrightness', new THREE.BufferAttribute(brights, 1));
  geo.setAttribute('aDriftFreq', new THREE.BufferAttribute(driftFreqs, 3));
  geo.setAttribute('aDriftAmp', new THREE.BufferAttribute(driftAmps, 1));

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

// Kept as an exported utility for themes.js's opt-in seasonal decor (Christmas/Easter
// wisps, Ramadan lanterns — owner-selected, off by default) even though the Sky class
// itself no longer uses it for the permanent ambient sky.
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
    const length = THREE.MathUtils.randFloat(8, 15);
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
      const ramp = t < 0.5 ? t * 2 : (1 - t) * 2;
      s.line.material.opacity = ramp * 0.55; // real meteors are a quick, faint flick — not a bold bright line
      if (t >= 1) {
        this.group.remove(s.line);
        s.line.geometry.dispose();
        s.line.material.dispose();
        this.active.splice(i, 1);
      }
    }
  }
}

// Four depth bands, far to near. Counts come from tier.js (now four entries instead of
// three); sizes stay small throughout — the nearest band is still a point of light, not
// a visible disc — and parallaxFactor is what makes each band answer to camera movement
// differently (the dome texture + drifting nebula blobs this replaced didn't react to
// the camera at all, which is exactly what read as static/flat).
const LAYER_SPECS = [
  { radiusMin: 260, radiusMax: 320, sizeMin: 0.5, sizeMax: 1.1, brightMin: 0.18, brightMax: 0.45, speedMin: 0.25, speedMax: 0.7, driftAmpMin: 0.4, driftAmpMax: 1.1, driftFreqMin: 0.015, driftFreqMax: 0.04, parallaxFactor: 0.015 },
  { radiusMin: 195, radiusMax: 260, sizeMin: 0.8, sizeMax: 1.5, brightMin: 0.3, brightMax: 0.62, speedMin: 0.3, speedMax: 0.9, driftAmpMin: 0.7, driftAmpMax: 1.8, driftFreqMin: 0.02, driftFreqMax: 0.055, parallaxFactor: 0.035 },
  { radiusMin: 135, radiusMax: 195, sizeMin: 1.1, sizeMax: 1.9, brightMin: 0.45, brightMax: 0.8, speedMin: 0.35, speedMax: 1.1, driftAmpMin: 1.1, driftAmpMax: 2.6, driftFreqMin: 0.025, driftFreqMax: 0.07, parallaxFactor: 0.07 },
  { radiusMin: 90, radiusMax: 135, sizeMin: 1.4, sizeMax: 2.2, brightMin: 0.55, brightMax: 1.0, speedMin: 0.4, speedMax: 1.4, driftAmpMin: 1.6, driftAmpMax: 3.4, driftFreqMin: 0.03, driftFreqMax: 0.09, parallaxFactor: 0.13 },
];

export class Sky {
  constructor(starCounts = [2200, 1800, 1200, 700]) {
    this.group = new THREE.Group();
    this.group.name = 'sky';
    this.uniforms = { uTime: { value: 0 } };

    this.moon = buildMoon();
    this.group.add(this.moon);

    this.layers = LAYER_SPECS.map((spec, i) => {
      const count = starCounts[i] ?? starCounts[starCounts.length - 1];
      const points = buildStarLayer({ count, ...spec }, this.uniforms);
      const holder = new THREE.Group();
      holder.add(points);
      holder.userData.parallaxFactor = spec.parallaxFactor;
      this.group.add(holder);
      return holder;
    });

    this.shootingStars = new ShootingStars(this.group);
    this._camStart = null;
    this._tmpCamDelta = new THREE.Vector3();
  }

  // cameraPos is optional so callers that haven't been updated yet still work (no
  // parallax, same as before) rather than throwing.
  update(dt, elapsed, cameraPos) {
    this.uniforms.uTime.value = elapsed;
    this.group.rotation.y += THREE.MathUtils.degToRad(0.1) * dt;
    this.shootingStars.update(dt);

    if (cameraPos) {
      if (!this._camStart) this._camStart = cameraPos.clone();
      this._tmpCamDelta.subVectors(cameraPos, this._camStart);
      this.layers.forEach((holder) => {
        const f = holder.userData.parallaxFactor;
        holder.position.set(-this._tmpCamDelta.x * f, -this._tmpCamDelta.y * f * 0.4, -this._tmpCamDelta.z * f);
      });
    }
  }
}
