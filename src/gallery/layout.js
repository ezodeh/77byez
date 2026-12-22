import * as THREE from 'three';
import { buildPanel, widthForPanel } from './panels.js';
import { buildLectern } from './lecterns.js';

const CENTER_CLEAR_RADIUS = 8;
const MIN_SPACING = 3.6;
const RX = 34; // hall is 74 wide -> half 37, minus edge margin
const RZ = 25; // hall is 54 deep -> half 27, minus edge margin
const ROW_FRACTIONS = [0.3, 0.53, 0.77, 1.0]; // evenly spaced -> consistent radial gap between every row

function ellipseRadiusAt(angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return 1 / Math.sqrt((c * c) / (RX * RX) + (s * s) / (RZ * RZ));
}

// Places panels along a row by their real width instead of equal angle slices — a row
// mixing narrow and wide panels would otherwise crowd wherever the wide ones land, since
// equal angular steps assume every panel is the island's blended average width. Any
// leftover span is split evenly at both ends to keep the row centered on the aisle;
// if a row is packed at exactly its estimated capacity, gaps shrink evenly rather than
// letting panels overlap.
function placeRowAngles(rowPanels, rowRadius, baseAngle, angularSpan) {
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

function groupByDomain(panels, domainOrder) {
  const map = new Map(domainOrder.map((d) => [d, []]));
  for (const p of panels) {
    if (!map.has(p.domain)) map.set(p.domain, []);
    map.get(p.domain).push(p);
  }
  return map;
}

// Keeps adjacency-linked panels (e.g. u-planet / u-sea) next to each other along the arc.
function orderWithAdjacency(list) {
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

// Clusters panels into 7 domain "islands" fanned around the hall, leaves the center
// clear for the logo, and keeps adjacency pairs side by side. Each island uses only as
// many rows as it needs and spreads its panels across them proportional to each row's
// arc-length capacity, so no row ends up overcrowded or left holding one lonely panel.
export function buildLayout(panels, domains) {
  const domainOrder = Object.keys(domains);
  const n = domainOrder.length;
  const grouped = groupByDomain(panels, domainOrder);

  const root = new THREE.Group();
  root.name = 'gallery-layout';
  const lecternList = [];
  const panelMeshes = [];
  const islands = [];

  const angleStep = (Math.PI * 2) / n;
  const startAngle = Math.PI - ((n - 1) / 2) * angleStep;

  domainOrder.forEach((domainId, islandIndex) => {
    const list = orderWithAdjacency(grouped.get(domainId) || []);
    if (!list.length) return;
    const baseAngle = startAngle + islandIndex * angleStep;
    const angularSpan = angleStep * 0.82;

    const islandGroup = new THREE.Group();
    islandGroup.name = `island-${domainId}`;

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
        const angle = angles[i];
        const x = rowRadius * Math.sin(angle);
        const z = rowRadius * Math.cos(angle);

        const unit = new THREE.Group();
        unit.position.set(x, 0, z);
        unit.lookAt(0, 0, 0);

        const panelMesh = buildPanel(panel);
        unit.add(panelMesh);

        // Lectern sits between the panel and the hall center — the natural approach path.
        // (Local +Z is toward the center after unit.lookAt(0,0,0), not -Z — verified
        // empirically; the old -Z value had every lectern sitting behind its panel from
        // the center, invisible on a normal approach, since the very first build.)
        const lectern = buildLectern(panel);
        lectern.position.set(0.3, 0, 1.1);
        unit.add(lectern);

        islandGroup.add(unit);
        panelMeshes.push(panelMesh);
        lecternList.push(lectern);
      });
    });

    islands.push(islandGroup);
    root.add(islandGroup);
  });

  return { root, panelMeshes, lecterns: lecternList, islands };
}