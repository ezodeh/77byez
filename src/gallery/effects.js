import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FilmPass } from 'three/examples/jsm/postprocessing/FilmPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// A cheap per-pixel radial chromatic-aberration shift — real camera lenses don't focus
// every wavelength to quite the same point, so edges away from center pick up a slight
// red/blue fringe. Barely perceptible at the frame center (where it matters least) and
// strongest at the corners, which is also where a real lens shows it most.
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    strength: { value: 0.0022 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float strength;
    varying vec2 vUv;
    void main() {
      vec2 toCenter = vUv - 0.5;
      float d = length(toCenter);
      vec2 offset = toCenter * d * strength;
      float r = texture2D(tDiffuse, vUv - offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + offset).b;
      float a = texture2D(tDiffuse, vUv).a;
      gl_FragColor = vec4(r, g, b, a);
    }
  `,
};

const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    darkness: { value: 1.1 },
    offset: { value: 1.25 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float darkness;
    uniform float offset;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - 0.5) * offset;
      float vig = 1.0 - dot(uv, uv);
      vig = clamp(pow(vig, darkness), 0.0, 1.0);
      gl_FragColor = vec4(texel.rgb * vig, texel.a);
    }
  `,
};

export function setupRenderer(renderer, tier = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const cap = tier.pixelRatioCap ?? 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
}

export function createEffects(renderer, scene, camera, tier = {}) {
  const size = new THREE.Vector2(window.innerWidth, window.innerHeight);
  const renderTarget = new THREE.WebGLRenderTarget(size.x, size.y, {
    samples: 4,
    type: THREE.HalfFloatType,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  composer.addPass(new RenderPass(scene, camera));

  let bloomPass = null;
  if (tier.bloom !== false) {
    bloomPass = new UnrealBloomPass(size, 0.38, 0.25, 0.85);
    composer.addPass(bloomPass);
  }

  // Depth of field: the logo sits in focus (it's the centerpiece everyone looks at first),
  // the panel rows ahead of and behind it soften — real depth cue a flat-focus render never
  // has, and cheap here since it only runs on the hero/preview camera, not immersive mode.
  let bokehPass = null;
  if (tier.dof !== false) {
    bokehPass = new BokehPass(scene, camera, { focus: 10, aperture: 0.0014, maxblur: 0.012 });
    composer.addPass(bokehPass);
  }

  composer.addPass(new ShaderPass(VignetteShader));
  composer.addPass(new ShaderPass(ChromaticAberrationShader));

  let filmPass = null;
  if (tier.grain) {
    filmPass = new FilmPass(0.1, false);
    composer.addPass(filmPass);
  }

  function setSize(w, h) {
    composer.setSize(w, h);
    if (bloomPass) bloomPass.setSize(w, h);
    if (bokehPass) bokehPass.setSize(w, h);
  }

  return { composer, bloomPass, bokehPass, setSize };
}
