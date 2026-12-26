// Pure-browser-API fetch for the Look 26 liquid logo's shape/SDF assets — no three.js
// import here on purpose, so main.js can kick this off immediately on boot (in parallel
// with the site's own data fetch) without paying for the three.js bundle it would
// otherwise need to wait for. liquidLogo.js imports and awaits the same cached promise
// instead of fetching again once it actually constructs the logo.
const ASSETS = '/logo/look26/';

// The shape files are gzipped but named .bin, so no server adds its own encoding header.
async function loadBuffer(name) {
  const res = await fetch(ASSETS + name);
  if (!res.ok) throw new Error(`missing ${name}`);
  const buf = await res.arrayBuffer();
  const head = new Uint8Array(buf, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) throw new Error(`${name} is not the expected file`);
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

let cached = null;

// Safe to call speculatively and more than once: the network requests only ever start
// once, and every caller gets the same promise. Safe to call even when the liquid logo
// will turn out not to be wanted (e.g. site.json later overrides the tier to LOW) — the
// cost of a wrong guess is some wasted bandwidth, not a correctness problem, and is only
// ever attempted when the cheap, data-independent checks below already look favourable.
export function preloadLiquidAssets() {
  if (cached) return cached;
  cached = Promise.all([
    fetch(ASSETS + 'sdf_meta.json').then((r) => {
      if (!r.ok) throw new Error('missing sdf_meta.json');
      return r.json();
    }),
    ...['sdf_glass.bin', 'sdf_cavity.bin', 'glass.bin'].map(loadBuffer),
  ]);
  return cached;
}

// Same check as controlsMobile.js's isTouchDevice(), duplicated rather than imported:
// that module pulls in three.js, which main.js otherwise defers behind a dynamic
// import until after the WebGL check, specifically so a visitor who fails it never
// pays for three.js at all — importing it here just for this one flag would undo that.
function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

// Cheap, synchronous, data-independent signal for whether it's worth starting the
// fetch this early, before site.json (and so the real tier/logoAsset config) has
// loaded: the two things that unconditionally rule the liquid logo out regardless of
// what site.json later says. A wrong guess here (e.g. site.json overrides the tier to
// LOW) only wastes some bandwidth, never breaks correctness.
export function shouldPreloadLiquidAssets() {
  return !isTouchDevice() && typeof DecompressionStream !== 'undefined';
}
