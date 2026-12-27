// Biome table and smooth climate-space blending.
// Each biome sits at a point in (temperature, moisture) space; weights fall off with a
// gaussian kernel and are normalised, so neighbouring biomes blend instead of switching.

export const BIOMES = [
  {
    id: 'meadow', name: 'Ährenfeld', temp: 0.58, moist: 0.42,
    relief: { amp: 7, scale: 180, sharp: 1.0 },
    ground: [0.30, 0.32, 0.12], ground2: [0.40, 0.36, 0.16],
    grass: { dens: 1.0, tip: [0.66, 0.50, 0.15], height: 1.0 }, flowers: 0.75,
    objects: { oak: 0.004, birch: 0.0015, rock: 0.006, boulder: 0.0015, bush: 0.006 },
  },
  {
    id: 'forest', name: 'Tannwald', temp: 0.46, moist: 0.80,
    relief: { amp: 11, scale: 140, sharp: 1.1 },
    ground: [0.17, 0.25, 0.09], ground2: [0.24, 0.22, 0.12],
    grass: { dens: 0.75, tip: [0.30, 0.46, 0.12], height: 0.7 }, flowers: 0.25,
    objects: { pine: 0.11, oak: 0.04, birch: 0.025, rock: 0.012, bush: 0.03 },
  },
  {
    id: 'desert', name: 'Glutsande', temp: 0.84, moist: 0.17,
    relief: { amp: 9, scale: 110, sharp: 0.6, dunes: 1 },
    ground: [0.74, 0.58, 0.37], ground2: [0.66, 0.48, 0.30],
    grass: { dens: 0.04, tip: [0.72, 0.60, 0.30], height: 0.5 }, flowers: 0.0,
    objects: { cactus: 0.010, deadbush: 0.012, rock: 0.006, boulder: 0.003 },
  },
  {
    id: 'steppe', name: 'Dürrsteppe', temp: 0.80, moist: 0.32,
    relief: { amp: 6, scale: 220, sharp: 1.0 },
    ground: [0.55, 0.47, 0.25], ground2: [0.62, 0.50, 0.28],
    grass: { dens: 0.65, tip: [0.80, 0.64, 0.30], height: 0.8 }, flowers: 0.15,
    objects: { acacia: 0.006, deadbush: 0.01, rock: 0.008, boulder: 0.003 },
  },
  {
    id: 'tundra', name: 'Frostheide', temp: 0.12, moist: 0.45,
    relief: { amp: 10, scale: 160, sharp: 1.2 },
    ground: [0.30, 0.34, 0.27], ground2: [0.46, 0.50, 0.50],
    grass: { dens: 0.35, tip: [0.62, 0.62, 0.48], height: 0.45 }, flowers: 0.05,
    objects: { pine: 0.018, rock: 0.016, boulder: 0.006 },
  },
];

// Mountains are driven by their own mask noise, not by climate.
export const MOUNTAIN = {
  id: 'mountains', name: 'Graufelsgebirge',
  ground: [0.30, 0.30, 0.31], ground2: [0.23, 0.24, 0.27],
  grass: { dens: 0.2, tip: [0.50, 0.55, 0.30], height: 0.5 }, flowers: 0.05,
  objects: { pine: 0.012, rock: 0.03, boulder: 0.01 },
};

export const ALL_BIOMES = [...BIOMES, MOUNTAIN];
const SIGMA2 = 0.022; // kernel width in climate space (bigger = softer borders)

// Writes normalised weights for BIOMES into out (length BIOMES.length).
export function climateWeights(t, m, out) {
  let sum = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const dt = t - b.temp, dm = m - b.moist;
    const w = Math.exp(-(dt * dt + dm * dm) / SIGMA2);
    out[i] = w; sum += w;
  }
  if (sum < 1e-9) { out.fill(0); out[0] = 1; return out; }
  for (let i = 0; i < BIOMES.length; i++) out[i] /= sum;
  return out;
}
