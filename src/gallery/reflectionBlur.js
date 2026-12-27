import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Three rounds of feedback kept saying the floor reflection "still isn't blurry enough"
// even as REFLECTION_HAZE_SCALE (see floor.js) was pushed lower and lower. Pure
// under-sampling-then-upscale has a ceiling: push it too far and the result stops reading
// as "soft haze" and starts reading as blocky/pixelated instead — a different (worse)
// defect that no amount of further scale-lowering fixes, because it was never blur to
// begin with. This adds a real post-process blur pass on top, so the floor gets genuine
// smoothing instead of just ever-smaller blocks.
//
// Reflector (three/examples) renders a fresh reflection into its own internal render
// target every frame, from inside its onBeforeRender hook, immediately before the mesh
// itself is drawn in that same renderer.render() call — there's no seam to inject an
// external pass between those two steps, so this wraps that same hook instead: run the
// original (populates the sharp/hazy source texture), blur it with the renderer that's
// already bound and available as onBeforeRender's own first argument, then repoint the
// Reflector's own tDiffuse uniform at the blurred result before its material actually
// draws. onBeforeRender is a standard, designed-to-be-overridden Object3D hook — not a
// private internal — so this holds across normal library use.
export function makeReflectionBlurry(reflector, { spread = 3 } = {}) {
  const sourceTarget = reflector.getRenderTarget();
  const blurTarget = new THREE.WebGLRenderTarget(sourceTarget.width, sourceTarget.height, {
    type: THREE.HalfFloatType,
  });

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      texelSize: { value: new THREE.Vector2(spread / sourceTarget.width, spread / sourceTarget.height) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    // Single-pass 5x5 weighted box blur (not two-pass separable Gaussian) — simpler, and
    // plenty at these already-tiny source resolutions (REFLECTION_HAZE_SCALE keeps this
    // well under a few hundred px a side), so the extra passes a true Gaussian needs would
    // cost more than they'd visibly improve.
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 texelSize;
      varying vec2 vUv;
      void main() {
        vec4 sum = vec4(0.0);
        float total = 0.0;
        for (int x = -2; x <= 2; x++) {
          for (int y = -2; y <= 2; y++) {
            float w = 1.0 - (abs(float(x)) + abs(float(y))) * 0.08;
            vec2 uv = clamp(vUv + vec2(float(x), float(y)) * texelSize, 0.0, 1.0);
            sum += texture2D(tDiffuse, uv) * w;
            total += w;
          }
        }
        gl_FragColor = sum / total;
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new FullScreenQuad(material);
  const originalOnBeforeRender = reflector.onBeforeRender;

  reflector.onBeforeRender = function (rendererArg, scene, camera) {
    originalOnBeforeRender.call(this, rendererArg, scene, camera);
    const prevTarget = rendererArg.getRenderTarget();
    material.uniforms.tDiffuse.value = sourceTarget.texture;
    rendererArg.setRenderTarget(blurTarget);
    quad.render(rendererArg);
    rendererArg.setRenderTarget(prevTarget);
    reflector.material.uniforms.tDiffuse.value = blurTarget.texture;
  };

  return {
    dispose() {
      blurTarget.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}
