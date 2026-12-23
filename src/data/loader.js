// Runtime data loading (admin edits are live — no rebuild needed).
const cache = new Map();

function fetchJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(path, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`Failed to load ${path}: ${r.status}`);
    return r.json();
  });
  cache.set(path, p);
  return p;
}

export const loadWorks = () => fetchJSON('/data/works.json');
export const loadSite = () => fetchJSON('/data/site.json');
export const loadPartners = () => fetchJSON('/data/partners.json');

export async function loadAll() {
  const [works, site, partners] = await Promise.all([
    loadWorks(), loadSite(), loadPartners(),
  ]);
  return { works, site, partners };
}

export function clearCache() {
  cache.clear();
}
