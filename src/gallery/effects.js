import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FilmPass } from 'three/examples/jsm/postprocessing/FilmPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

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
      // Alpha is only a "keep out of bloom" mark until here (see keepLogoOutOfBloom); the page needs an opaque picture.
      gl_FragColor = vec4(texel.rgb * vig, 1.0);
    }
  `,
};

export function setupRenderer(renderer, tier = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const cap = tier.pixelRatioCap ?? 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  // A floating object with no shadow underneath is one of the clearest "this isn't real"
  // cues a render can have, however good the lighting on the object itself is — ground
  // contact is what a shadow sells.
  if (tier.shadows !== false) {
    renderer.shadowMap.enabled = true;
    // VSM (not PCFSoftShadowMap) specifically because it supports a real, large, smooth
    // blur radius (shadow.radius + shadow.blurSamples on the light, see scene.js) — PCF's
    // soft variant blurs via a small fixed-count sample kernel that bands once its radius
    // is pushed much past 3-4, so it couldn't give the logo's shadow the soft, diffuse
    // edge asked for.
    renderer.shadowMap.type = THREE.VSMShadowMap;
  }
}

// The liquid logo writes alpha 0, everything else in the scene ends up at 1. Bloom skips
// whatever is marked that way, so the logo never glows past its own outline while the
// rest of the gallery blooms exactly as before.
function keepLogoOutOfBloom(bloomPass) {
  const mat = bloomPass.materialHighPassFilter;
  if (!mat || !/void\s+main\s*\(\s*\)/.test(mat.fragmentShader)) {
    console.error('[effects] UnrealBloomPass has changed: the logo is not kept out of bloom');
    return;
  }
  mat.fragmentShader = `${mat.fragmentShader.replace(/void\s+main\s*\(\s*\)/, 'void brightParts()')}
    void main() {
      brightParts();
      gl_FragColor.rgb *= step(0.999, texture2D(tDiffuse, vUv).a);
    }`;
  mat.needsUpdate = true;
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
    keepLogoOutOfBloom(bloomPass);
    composer.addPass(bloomPass);
  }

  composer.addPass(new ShaderPass(VignetteShader));

  let filmPass = null;
  if (tier.grain) {
    filmPass = new FilmPass(0.1, false);
    composer.addPass(filmPass);
  }

  function setSize(w, h) {
    composer.setSize(w, h);
    if (bloomPass) bloomPass.setSize(w, h);
  }

  return { composer, bloomPass, setSize };
}
