// Megastructure sites: deterministic from the seed, at most one per 2600 m cell.
// Shared by terrain (foundation pads), scatter (no trees inside) and the renderer.
import { hash3 } from './simplex.js';

export const SITE_CELL = 2600;
// the models are in metres (160-325 m tall); the world shows them this much larger
export const GIANT = 3.0;
export const SITE_TYPES = ['horizon', 'corona', 'orbit', 'monolith']; // assets/structures/<type>.glb
// footprint radius (m, before per-site scale); the ground is level inside it
export const SITE_INFO = {
  horizon: { r: 210, flat: 1 },
  corona: { r: 300, flat: 1 },
  orbit: { r: 50, flat: 1, scale: 1, interior: true }, // can be entered, so it stands at its true size
  monolith: { r: 156, flat: 1 },
};
const MARGIN = 700; // keeps every footprint + fade inside its own cell

// hand-placed landmarks visible from the start
export const FIXED_SITES = [
  { x: -1400, z: -1000, type: 'horizon', rot: 1.35, s: 1.0 },
  { x: 1300, z: -900, type: 'corona', rot: -0.95, s: 1.0 },
  { x: -900, z: 800, type: 'monolith', rot: 2.0, s: 1.0 },
  { x: 430, z: 330, type: 'orbit', rot: -2.205, s: 1.0 },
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
  return { x, z, type, rot: hash3(seed + 35, ci, cj) * Math.PI * 2, s: SITE_INFO[type].interior ? 1 : 0.85 + hash3(seed + 36, ci, cj) * 0.4, ci, cj, fixed: false };
}
