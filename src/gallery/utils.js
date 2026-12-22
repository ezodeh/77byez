// Shared small helpers for the 3D gallery modules.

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