// Performance tier detection: HIGH (desktop) / MID (weak GPU, high-DPI laptops) / LOW (mobile).
// Manual override lives in site.json (`performanceTier`) or localStorage (admin preview).

const STORAGE_KEY = '77c-tier-override';

function isMobileUA() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)); // iPadOS
}

function detectTier() {
  if (isMobileUA()) return 'LOW';

  const cores = navigator.hardwareConcurrency || 4;
  const dpr = window.devicePixelRatio || 1;
  const mem = navigator.deviceMemory || 4;

  let gpuTier = 'HIGH';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    if (/swiftshader|llvmpipe|software/i.test(renderer)) gpuTier = 'LOW';
    else if (/intel/i.test(renderer) && dpr > 1.5) gpuTier = 'MID';
  } catch { /* WebGL probe unavailable, keep HIGH default */ }

  if (gpuTier === 'LOW' || mem <= 2 || cores <= 2) return 'LOW';
  if (gpuTier === 'MID' || mem <= 4 || cores <= 4 || dpr > 2) return 'MID';
  return 'HIGH';
}

export function getTier(configOverride) {
  try {
    const local = localStorage.getItem(STORAGE_KEY);
    if (local === 'HIGH' || local === 'MID' || local === 'LOW') return local;
  } catch { /* storage unavailable */ }

  if (configOverride && configOverride !== 'auto') {
    const up = configOverride.toUpperCase();
    if (up === 'HIGH' || up === 'MID' || up === 'LOW') return up;
  }
  return detectTier();
}

export const TIER_SETTINGS = {
  HIGH: {
    pixelRatioCap: 2,
    reflectorScale: 1,
    starCounts: [4800, 3200, 1900],
    bloom: true,
    grain: true,
    shadows: false,
    reflection: true,
    dof: true,
  },
  MID: {
    pixelRatioCap: 1.75,
    reflectorScale: 0.5,
    starCounts: [2200, 1400, 900],
    bloom: true,
    grain: false,
    shadows: false,
    reflection: true,
    dof: true,
  },
  LOW: {
    pixelRatioCap: 1.5,
    reflectorScale: 0.35,
    starCounts: [1400, 800, 500],
    bloom: false,
    grain: false,
    shadows: false,
    reflection: false,
    dof: false,
  },
};
