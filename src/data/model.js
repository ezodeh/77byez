// Pure helpers for turning raw works.json into the shapes the UI/gallery need.

export function sortByYearDesc(works) {
  return [...works].sort((a, b) => b.year - a.year || (a.order || 0) - (b.order || 0));
}

export function sortByYearAsc(works) {
  return [...works].sort((a, b) => a.year - b.year || (a.order || 0) - (b.order || 0));
}

export function featuredWorks(works) {
  const f = works.filter((w) => w.featured);
  return f.length ? f : sortByYearDesc(works).slice(0, 6);
}

export function worksByDomain(works, domain) {
  return works.filter((w) => w.domain === domain);
}

export function getWork(works, id) {
  return works.find((w) => w.id === id) || null;
}

export function getGroupWorks(works, groupId) {
  return works.filter((w) => w.group === groupId).sort((a, b) => (a.order || 0) - (b.order || 0));
}

// Previous/next work within the same domain, wrapping around — used by /work/<id> articles.
export function prevNextInDomain(works, work) {
  const list = worksByDomain(works, work.domain).sort((a, b) => (a.order || 0) - (b.order || 0));
  const idx = list.findIndex((w) => w.id === work.id);
  if (idx === -1 || list.length < 2) return { prev: null, next: null };
  const prev = list[(idx - 1 + list.length) % list.length];
  const next = list[(idx + 1) % list.length];
  return { prev, next };
}

// Previous/next panel within the same domain, wrapping around — used by the gallery popup.
export function prevNextPanelInDomain(panels, panel) {
  const list = panels.filter((p) => p.domain === panel.domain).sort((a, b) => a.order - b.order);
  const idx = list.findIndex((p) => p.id === panel.id);
  if (idx === -1 || list.length < 2) return { prev: null, next: null };
  const prev = list[(idx - 1 + list.length) % list.length];
  const next = list[(idx + 1) % list.length];
  return { prev, next };
}

// One panel per group (wide slab) + one panel per standalone work (narrow slab).
// Panels sharing an `adjacency` key are meant to be placed side by side by the layout algorithm.
export function buildPanels(data) {
  const { works, groups = {} } = data;
  const seenGroups = new Set();
  const panels = [];

  works.forEach((w, i) => {
    if (w.group) {
      if (seenGroups.has(w.group)) return;
      seenGroups.add(w.group);
      const groupWorks = getGroupWorks(works, w.group);
      const meta = groups[w.group] || {};
      panels.push({
        kind: 'group',
        id: w.group,
        domain: meta.domain || w.domain,
        title: meta.title || w.title,
        order: meta.order ?? i,
        works: groupWorks,
        width: 'wide',
        adjacency: null,
        lectern: groupWorks[0]?.lectern || 'popup',
        fliphtml_url: groupWorks[0]?.fliphtml_url || '',
      });
    } else {
      panels.push({
        kind: 'work',
        id: w.id,
        domain: w.domain,
        title: w.title,
        order: w.order ?? i,
        works: [w],
        width: 'narrow',
        adjacency: w.adjacency || null,
        lectern: w.lectern || 'popup',
        fliphtml_url: w.fliphtml_url || '',
      });
    }
  });

  return panels;
}

export function panelsByDomain(panels) {
  const map = new Map();
  for (const p of panels) {
    if (!map.has(p.domain)) map.set(p.domain, []);
    map.get(p.domain).push(p);
  }
  for (const list of map.values()) list.sort((a, b) => a.order - b.order);
  return map;
}
