// Performance tier detection: HIGH (desktop) / MID (weak GPU, high-DPI laptops) / LOW (mobile).
// Manual override lives in site.json (`performanceTier`) or localStorage (admin preview).

const STORAGE_KEY = '77c-tier-override';

function isMobileUA() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)); // iPadOS
}

// Every phone and tablet used to get hard-capped to LOW here, regardless of what GPU it
// actually had — meaning a current flagship phone, fully capable of the MID (or even HIGH)
// settings, always rendered with no bloom, no floor reflection and no shadow, the same as
// a decade-old budget device. Mobile now goes through the same capability read as desktop;
// the one mobile-specific adjustment left is refusing to call a touch device HIGH even if
// every signal reads that way, since the reported numbers (deviceMemory especially) are
// looser on mobile browsers than they are on desktop Chrome.
function detectTier() {
  const mobile = isMobileUA();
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

  let tier;
  if (gpuTier === 'LOW' || mem <= 2 || cores <= 2) tier = 'LOW';
  else if (gpuTier === 'MID' || mem <= 4 || cores <= 4 || dpr > 2) tier = 'MID';
  else tier = 'HIGH';

  if (mobile && tier === 'HIGH') tier = 'MID';
  return tier;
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
    starCounts: [2600, 2000, 1400, 800],
    bloom: true,
    grain: true,
    shadows: true,
    reflection: true,
  },
  MID: {
    pixelRatioCap: 1.75,
    reflectorScale: 0.5,
    starCounts: [1300, 1000, 700, 400],
    bloom: true,
    grain: false,
    shadows: true,
    reflection: true,
  },
  LOW: {
    pixelRatioCap: 1.5,
    reflectorScale: 0.35,
    starCounts: [800, 600, 420, 240],
    bloom: false,
    grain: false,
    shadows: false,
    reflection: false,
  },
};
