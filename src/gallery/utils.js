// Shared small helpers for the 3D gallery modules.
import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();

// Crops (never stretches) a loaded texture to fill a frame of the given aspect ratio,
// the same idea as CSS `object-fit: cover`.
function fitTextureCover(texture, frameAspect) {
  const imgAspect = texture.image.width / texture.image.height;
  if (imgAspect > frameAspect) {
    const scale = frameAspect / imgAspect;
    texture.repeat.set(scale, 1);
    texture.offset.set((1 - scale) / 2, 0);
  } else {
    const scale = imgAspect / frameAspect;
    texture.repeat.set(1, scale);
    texture.offset.set(0, (1 - scale) / 2);
  }
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
}

// A plane that shows a neutral placeholder color until `src` finishes loading, then
// crops it to fill the w×h frame without distortion — used for any admin-uploaded photo
// placed directly in the 3D scene (panel covers, lectern images).
export function buildImagePlane(src, w, h) {
  // Not `transparent: true` — a photo has no alpha channel, so marking it transparent
  // only put it in the same blended/sorted render queue as the glass panel body behind
  // it, letting that glass tint bleed through instead of showing a solid, opaque photo.
  // depthWrite stays at its default (true): this plane is fully opaque and sits in the
  // opaque render pass, which always runs before the glass body's transparent pass — if
  // it doesn't write depth, that later pass has no record it's there and paints right
  // over it, which is what actually caused photos to read as faint/"printed on the glass"
  // regardless of how dim or non-transmissive the glass itself was tuned to be.
  // fog: false — this is the panel's own self-illuminated content (a backlit photo on a
  // luminous diffuser), not a plain object sitting in the gallery's dark air; it must not
  // fade to the scene's near-black fog colour at ordinary walking distance. See
  // buildC5BackingMaterial in panelMaterialExperiments.js for the full diagnosis.
  const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1e, fog: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  textureLoader.load(src, (tex) => {
    fitTextureCover(tex, w / h);
    mat.map = tex;
    mat.color.set(0xffffff);
    mat.needsUpdate = true;
  });
  return mesh;
}

export function disposeObject3D(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((m) => {
        Object.keys(m).forEach((key) => {
          const value = m[key];
          if (value && value.isTexture) value.dispose();
        });
        m.dispose();
      });
    }
  });
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
