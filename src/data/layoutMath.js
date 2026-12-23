// Pure, framework-agnostic positioning math for the radial gallery layout — shared
// between the real 3D scene (gallery/layout.js turns these numbers into actual THREE.js
// object transforms) and the admin's bird's-eye layout editor (which only needs plain
// numbers to draw a 2D map, so it doesn't need to pull three.js into the admin bundle).

export const CENTER_CLEAR_RADIUS = 8;
export const MIN_SPACING = 3.6;
export const RX = 34; // hall is 74 wide -> half 37, minus edge margin
export const RZ = 25; // hall is 54 deep -> half 27, minus edge margin
export const ROW_FRACTIONS = [0.3, 0.53, 0.77, 1.0]; // evenly spaced -> consistent radial gap between every row
export const NARROW_WIDTH = 1.4;
export const CUSTOM_WIDTH_RANGE = [1, 6];
export const CUSTOM_HEIGHT_RANGE = [1.5, 4.5];

// A single-work panel can override its own glass footprint from the admin's panel
// builder (work.panelWidth/panelHeight) — clamped so a stray value can't break row
// spacing (width) or badly clip content (height). Grouped panels (several works sharing
// one wide slab) keep the auto-computed size; there's no single work to hang an override
// off of there.
export function widthForPanel(panel) {
  if (panel.works?.length === 1) {
    const override = panel.works[0].panelWidth;
    if (typeof override === 'number' && override > 0) {
      return Math.min(CUSTOM_WIDTH_RANGE[1], Math.max(CUSTOM_WIDTH_RANGE[0], override));
    }
  }
  if (panel.width !== 'wide') return NARROW_WIDTH;
  const n = panel.works.length;
  return Math.min(3.4, Math.max(2.6, 2.6 + (n - 2) * 0.25));
}

// Height doesn't affect row placement (it's vertical, the layout is a flat radial map),
// so unlike width this only ever needs the panel's own single-work override or the
// caller's default — no spacing math depends on it.
export function heightForPanel(panel, defaultHeight) {
  if (panel.works?.length === 1) {
    const override = panel.works[0].panelHeight;
    if (typeof override === 'number' && override > 0) {
      return Math.min(CUSTOM_HEIGHT_RANGE[1], Math.max(CUSTOM_HEIGHT_RANGE[0], override));
    }
  }
  return defaultHeight;
}

export function ellipseRadiusAt(angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return 1 / Math.sqrt((c * c) / (RX * RX) + (s * s) / (RZ * RZ));
}

// Places panels along a row by their real width instead of equal angle slices — a row
// mixing narrow and wide panels would otherwise crowd wherever the wide ones land, since
// equal angular steps assume every panel is the island's blended average width. Any
// leftover span is split evenly at both ends to keep the row centered on the aisle;
// if a row is packed at exactly its estimated capacity, gaps shrink evenly rather than
// letting panels overlap.
export function placeRowAngles(rowPanels, rowRadius, baseAngle, angularSpan) {
  const angularWidths = rowPanels.map((p) => widthForPanel(p) / rowRadius);
  const totalWidth = angularWidths.reduce((a, b) => a + b, 0);
  const n = rowPanels.length;
  const idealGap = MIN_SPACING / rowRadius;
  const totalWithIdealGaps = totalWidth + idealGap * Math.max(0, n - 1);

  let gap = idealGap;
  let edgePad = 0;
  if (totalWithIdealGaps <= angularSpan) {
    edgePad = (angularSpan - totalWithIdealGaps) / 2;
  } else {
    // Rare overflow (rounding, or an unlucky mix of wide panels): shrink the gap between
    // panels, never the panels themselves, so the row still fits its allotted span.
    const availableForGaps = Math.max(0, angularSpan - totalWidth);
    gap = n > 1 ? availableForGaps / (n - 1) : 0;
  }

  const angles = [];
  let cursor = baseAngle - angularSpan / 2 + edgePad;
  rowPanels.forEach((_, i) => {
    angles.push(cursor + angularWidths[i] / 2);
    cursor += angularWidths[i] + gap;
  });
  return angles;
}

export function groupByDomain(panels, domainOrder) {
  const map = new Map(domainOrder.map((d) => [d, []]));
  for (const p of panels) {
    if (!map.has(p.domain)) map.set(p.domain, []);
    map.get(p.domain).push(p);
  }
  return map;
}

// Keeps adjacency-linked panels (e.g. u-planet / u-sea) next to each other along the arc.
export function orderWithAdjacency(list) {
  const sorted = [...list].sort((a, b) => a.order - b.order);
  const out = [];
  const used = new Set();
  for (const p of sorted) {
    if (used.has(p.id)) continue;
    out.push(p);
    used.add(p.id);
    if (p.adjacency) {
      const partner = sorted.find((q) => q.adjacency === p.adjacency && q.id !== p.id && !used.has(q.id));
      if (partner) { out.push(partner); used.add(partner.id); }
    }
  }
  return out;
}

// The work carrying a manual floor-position override for this panel, if the admin has
// dragged it in the bird's-eye layout editor — same "first member wins" convention as
// panelLayout/lecternImage/lecternText for group panels.
function floorOverride(panel) {
  return panel.works.find((w) => w.floorPosition)?.floorPosition || null;
}

// Computes every panel's world x/z and facing rotation (radians, Y axis) — clusters
// panels into domain "islands" fanned around the hall, leaves the center clear for the
// logo, and keeps adjacency pairs side by side. Each island uses only as many rows as it
// needs and spreads its panels across them proportional to each row's arc-length
// capacity. Any panel with a manual floorPosition (set via the admin's layout editor)
// uses that instead of the computed position.
export function computeLayoutTransforms(panels, domains) {
  const domainOrder = Object.keys(domains);
  const n = domainOrder.length;
  const grouped = groupByDomain(panels, domainOrder);
  const transforms = [];

  const angleStep = (Math.PI * 2) / n;
  const startAngle = Math.PI - ((n - 1) / 2) * angleStep;

  domainOrder.forEach((domainId, islandIndex) => {
    const list = orderWithAdjacency(grouped.get(domainId) || []);
    if (!list.length) return;
    const baseAngle = startAngle + islandIndex * angleStep;
    const angularSpan = angleStep * 0.82;

    const boundaryRadius = ellipseRadiusAt(baseAngle);
    const avgWidth = list.reduce((s, p) => s + widthForPanel(p), 0) / list.length || 2;
    const rowRadii = ROW_FRACTIONS.map((frac) => CENTER_CLEAR_RADIUS + (boundaryRadius - CENTER_CLEAR_RADIUS) * frac);
    const rowCapacities = rowRadii.map((r) => Math.max(1, Math.floor((r * angularSpan) / (avgWidth + MIN_SPACING))));

    // Use only as many rows as needed to comfortably hold this island's panels, and split
    // the count proportionally to each row's capacity — filling every row front-to-back
    // to its max before spilling into the next left a handful of panels stranded alone in
    // a mostly-empty outer row (each panel visually isolated, facing empty space).
    let rowsNeeded = 1;
    let capacitySum = rowCapacities[0];
    while (capacitySum < list.length && rowsNeeded < ROW_FRACTIONS.length) {
      capacitySum += rowCapacities[rowsNeeded];
      rowsNeeded += 1;
    }

    const usedCapacities = rowCapacities.slice(0, rowsNeeded);
    const usedCapacitySum = usedCapacities.reduce((a, b) => a + b, 0);
    const rowCounts = usedCapacities.map((cap) => Math.round((list.length * cap) / usedCapacitySum));
    let diff = list.length - rowCounts.reduce((a, b) => a + b, 0);
    for (let i = 0; diff !== 0; i = (i + 1) % rowsNeeded) {
      if (diff > 0) { rowCounts[i] += 1; diff -= 1; }
      else if (rowCounts[i] > 0) { rowCounts[i] -= 1; diff += 1; }
    }

    let remaining = [...list];
    rowCounts.forEach((count, rowIdx) => {
      const rowPanels = remaining.splice(0, count);
      if (!rowPanels.length) return;
      const rowRadius = rowRadii[rowIdx];
      const angles = placeRowAngles(rowPanels, rowRadius, baseAngle, angularSpan);

      rowPanels.forEach((panel, i) => {
        const override = floorOverride(panel);
        if (override) {
          transforms.push({ panel, x: override.x, z: override.z, rotY: override.rotY });
          return;
        }
        const angle = angles[i];
        const x = rowRadius * Math.sin(angle);
        const z = rowRadius * Math.cos(angle);
        // Faces the center: local +Z toward the origin (verified empirically — see the
        // lectern positioning note in gallery/layout.js).
        const rotY = Math.atan2(-x, -z);
        transforms.push({ panel, x, z, rotY });
      });
    });
  });

  return transforms;
}
