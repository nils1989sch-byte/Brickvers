// Megastructure sites: deterministic from the seed, at most one per 2600 m cell.
// Shared by terrain (foundation pads), scatter (no trees inside) and the renderer.
import { hash3 } from './simplex.js';

export const SITE_CELL = 2600;
// structures are modelled at 1/GIANT of their size
export const GIANT = 3.0;
export const SITE_TYPES = ['bell', 'wedge', 'wreck', 'monolith', 'spire'];
// footprint radius (m, before scale) and how strongly the ground is levelled under it
export const SITE_INFO = {
  bell: { r: 240, flat: 1 },
  wedge: { r: 330, flat: 1 },
  wreck: { r: 375, flat: 0.55 },
  monolith: { r: 165, flat: 0.8 },
  spire: { r: 135, flat: 1 },
};
const MARGIN = 700; // keeps every footprint + fade inside its own cell

// hand-placed landmarks visible from the start
export const FIXED_SITES = [
  { x: -1400, z: -1000, type: 'wreck', rot: 0.9, s: 1.0 },
  { x: 1300, z: -900, type: 'bell', rot: 2.1, s: 1.0 },
  { x: -900, z: 800, type: 'wedge', rot: -0.7, s: 1.0 },
];

export const siteCell = (x, z) => [Math.floor(x / SITE_CELL), Math.floor(z / SITE_CELL)];

// raw site proposal for a cell (or null); the generator validates it against the terrain
export function proposeSite(seed, ci, cj) {
  for (const f of FIXED_SITES) {
    if (Math.floor(f.x / SITE_CELL) === ci && Math.floor(f.z / SITE_CELL) === cj) return { ...f, fixed: true, ci, cj };
  }
  if (hash3(seed + 31, ci, cj) > 0.62) return null;
  const span = SITE_CELL - 2 * MARGIN;
  const x = ci * SITE_CELL + MARGIN + hash3(seed + 32, ci, cj) * span;
  const z = cj * SITE_CELL + MARGIN + hash3(seed + 33, ci, cj) * span;
  const type = SITE_TYPES[Math.floor(hash3(seed + 34, ci, cj) * SITE_TYPES.length)];
  return { x, z, type, rot: hash3(seed + 35, ci, cj) * Math.PI * 2, s: 0.85 + hash3(seed + 36, ci, cj) * 0.4, ci, cj, fixed: false };
}
