// Weapons: data, and the first-person models that are not loaded from a file.
// All models point along -z, are about 1.3 units long and use the same units as the KITE K-17.
import * as THREE from 'three';

export const WEAPONS = [
  { id: 'kite', name: 'KITE K-17', kind: 'Sturmgewehr', auto: true, rpm: 600, mag: 30, reload: 1.7, pellets: 1, dmg: [5.5, 8.5], spread: 0.013, bloom: 0.012, aimed: 0.12, range: 220, falloff: 0, kick: 0.0075, flash: 1, sound: 'rifle' },
  { id: 'heron', name: 'HERON S-4', kind: 'Schrotflinte', auto: false, rpm: 80, mag: 6, reload: 2.3, pellets: 9, dmg: [5, 8], spread: 0.055, bloom: 0, aimed: 0.6, range: 70, falloff: 16, kick: 0.035, flash: 1.7, sound: 'shotgun' },
  { id: 'merlin', name: 'MERLIN P-9', kind: 'Pistole', auto: false, rpm: 360, mag: 15, reload: 1.2, pellets: 1, dmg: [11, 16], spread: 0.009, bloom: 0.012, aimed: 0.12, range: 150, falloff: 0, kick: 0.013, flash: 0.8, sound: 'pistol' },
];

const kit = () => {
  const g = new THREE.Group();
  const M = (color, metalness = 0.35, roughness = 0.45, o = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...o });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // box with chamfered long edges: reads as a machined part rather than a brick
  const C = (w, h, d, c = 0.012) => {
    const s = new THREE.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.lineTo(x, -y + c); s.lineTo(x, y - c); s.lineTo(x - c, y); s.lineTo(-x + c, y); s.lineTo(-x, y - c); s.lineTo(-x, -y + c); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: c * 0.6, bevelSize: c * 0.4, bevelSegments: 1 }).translate(0, 0, -d / 2);
  };
  const tube = (r, l, n = 18) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2);
  // open sight: a frame with tinted glass on a riser; returns the eye point
  const sight = (y, z, accent, w = 0.075, h = 0.062) => {
    const b = M('#15181c', 0.5, 0.4), t = 0.009;
    add(C(w * 0.8, 0.022, 0.12, 0.005), b, 0, y - h / 2 - 0.014, z);
    for (const s of [-1, 1]) add(C(t, h, 0.05, 0.003), b, s * w / 2, y, z);
    add(C(w + t, t, 0.05, 0.003), b, 0, y + h / 2, z); add(C(w + t, t, 0.05, 0.003), b, 0, y - h / 2, z);
    add(C(0.004, 0.02, 0.03, 0.001), accent, w / 2 + 0.007, y, z);
    const gm = new THREE.MeshStandardMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.16, metalness: 0, roughness: 0.1, depthWrite: false });
    add(new THREE.PlaneGeometry(w - t, h - t), gm, 0, y, z - 0.01);
    return { sight: new THREE.Vector3(0, y, z), glass: [{ mat: gm, base: 0.16 }] };
  };
  return { g, M, add, C, tube, sight };
};

// HERON S-4: short pump shotgun, white shell over graphite, lime accents
export function shotgunModel() {
  const { g, M, add, C, tube, sight } = kit();
  const white = M('#dfe3e4', 0.15, 0.5), dark = M('#1b1f24', 0.5, 0.42), mid = M('#3b424b', 0.45, 0.45), rubber = M('#101214', 0, 0.85), steel = M('#8f979f', 0.85, 0.3);
  const lime = M('#b7e51e', 0.05, 0.5), shell = M('#d8452c', 0.05, 0.5), brass = M('#d9a441', 0.8, 0.3), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.4, 0.3) });
  add(C(0.1, 0.125, 0.42), white, 0, 0.0, 0.0); add(C(0.104, 0.05, 0.34), dark, 0, -0.045, 0.0);
  add(C(0.07, 0.03, 0.62, 0.006), dark, 0, 0.075, -0.1);
  for (let i = 0; i < 9; i++) add(C(0.074, 0.012, 0.022, 0.003), mid, 0, 0.094, -0.36 + i * 0.045);
  add(tube(0.03, 0.62), dark, 0, 0.032, -0.52); add(tube(0.036, 0.07), steel, 0, 0.032, -0.82); add(tube(0.022, 0.072), rubber, 0, 0.032, -0.822);
  add(tube(0.026, 0.5), steel, 0, -0.038, -0.45); add(tube(0.03, 0.03), lime, 0, -0.038, -0.71);
  add(C(0.092, 0.085, 0.24, 0.02), white, 0, -0.035, -0.45);
  for (let i = 0; i < 5; i++) add(C(0.097, 0.05, 0.014, 0.012), rubber, 0, -0.04, -0.53 + i * 0.04);
  add(C(0.012, 0.05, 0.1, 0.003), glow, 0.054, 0.015, 0.1); add(C(0.004, 0.07, 0.03, 0.001), lime, -0.054, 0.005, 0.12);
  for (let i = 0; i < 4; i++) { add(new THREE.CylinderGeometry(0.015, 0.015, 0.062, 12), shell, -0.066, 0.01, -0.13 + i * 0.038); add(new THREE.CylinderGeometry(0.0155, 0.0155, 0.018, 12), brass, -0.066, -0.028, -0.13 + i * 0.038); }
  add(C(0.052, 0.17, 0.065, 0.016), rubber, 0, -0.14, 0.13, 0.32); add(C(0.02, 0.012, 0.12, 0.004), dark, 0, -0.1, 0.03); add(C(0.012, 0.05, 0.012, 0.003), lime, 0, -0.085, 0.045, 0.2);
  add(C(0.07, 0.075, 0.24, 0.016), dark, 0, 0.0, 0.3); add(C(0.078, 0.15, 0.1, 0.02), white, 0, -0.03, 0.4); add(C(0.08, 0.165, 0.026, 0.02), rubber, 0, -0.03, 0.465); add(C(0.08, 0.02, 0.08, 0.005), lime, 0, 0.03, 0.4);
  const o = sight(0.165, -0.02, lime);
  g.add(gloves(new THREE.Vector3(0, -0.13, 0.12), new THREE.Vector3(0, -0.08, -0.45)));
  return { group: g, muzzle: new THREE.Vector3(0, 0.032, -0.86), shouldered: true, ...o };
}

// MERLIN P-9: compact sidearm held in both hands
export function pistolModel() {
  const { g, M, add, C, tube, sight } = kit();
  const dark = M('#20242a', 0.55, 0.4), mid = M('#454d57', 0.5, 0.42), orange = M('#e0682a', 0.1, 0.5), rubber = M('#111315', 0, 0.85), steel = M('#9aa2aa', 0.85, 0.28), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 2.4) });
  add(C(0.07, 0.075, 0.42, 0.014), mid, 0, 0.03, -0.14); add(C(0.074, 0.03, 0.2, 0.008), dark, 0, 0.055, -0.22);
  for (let i = 0; i < 6; i++) add(C(0.075, 0.05, 0.008, 0.01), rubber, 0, 0.03, 0.0 + i * 0.013);
  add(C(0.062, 0.05, 0.36, 0.012), dark, 0, -0.03, -0.14); add(C(0.064, 0.018, 0.12, 0.004), orange, 0, -0.03, -0.24);
  add(tube(0.02, 0.05), steel, 0, 0.032, -0.37); add(tube(0.013, 0.052), rubber, 0, 0.032, -0.371);
  add(C(0.056, 0.2, 0.085, 0.018), rubber, 0, -0.14, 0.02, 0.24); add(C(0.06, 0.03, 0.095, 0.01), orange, 0, -0.245, 0.045, 0.24);
  add(C(0.012, 0.01, 0.1, 0.003), dark, 0, -0.1, -0.08); add(C(0.01, 0.045, 0.01, 0.003), steel, 0, -0.075, -0.065, 0.2);
  add(C(0.006, 0.008, 0.09, 0.001), glow, 0.036, 0.012, -0.2);
  const o = sight(0.125, -0.02, orange, 0.06, 0.048);
  const h = gloves(new THREE.Vector3(0, -0.13, 0.02), new THREE.Vector3(-0.02, -0.13, 0.0)); g.add(h);
  return { group: g, muzzle: new THREE.Vector3(0, 0.032, -0.4), shouldered: true, pose: new THREE.Vector3(-0.03, 0.0, -0.05), ...o };
}

// ---------- energy rifle view model ----------
// An original bullpup-style plasma rifle: graphite body, orange shell, glowing energy cell.
export function rifleModel() {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, metalness: 0.35, roughness: 0.42, ...o });
  const graphite = M('#24272c'), graphiteL = M('#3a3f47'), shell = M('#e0772a'), shellD = M('#b55a1c'), steel = M('#8d939b'), rubber = M('#15171a');
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // receiver + stock (the gun points along -z)
  add(B(0.085, 0.11, 0.62), graphite, 0, 0, 0.02);
  add(B(0.09, 0.04, 0.3), shell, 0, 0.07, -0.1);                 // orange top shell
  add(B(0.088, 0.035, 0.22), graphiteL, 0, 0.068, 0.15);
  add(B(0.092, 0.03, 0.18), shellD, 0, 0.06, 0.25, 0.25, 0, 0);    // sloped rear of the shell
  add(B(0.08, 0.13, 0.16), graphiteL, 0, -0.01, 0.38);            // butt
  add(B(0.084, 0.15, 0.03), rubber, 0, -0.01, 0.47);              // butt pad
  // front shroud: long angled slab like a blade
  add(B(0.07, 0.09, 0.42), graphiteL, 0, 0.005, -0.47);
  add(B(0.072, 0.02, 0.4), graphite, 0, 0.06, -0.46);
  add(B(0.074, 0.018, 0.12), shell, 0, 0.03, -0.62);
  add(B(0.066, 0.05, 0.12), graphite, 0, -0.03, -0.72, -0.35, 0, 0); // angled nose
  for (let i = 0; i < 5; i++) add(B(0.074, 0.012, 0.02), rubber, 0, 0.02, -0.33 - i * 0.055); // heat slots
  // barrel + emitter ring
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8).rotateX(Math.PI / 2), steel, 0, 0.0, -0.75);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.6) });
  const core = add(new THREE.TorusGeometry(0.022, 0.006, 6, 12), coreMat, 0, 0.0, -0.83);
  // optic
  add(B(0.05, 0.05, 0.14), graphite, 0, 0.13, -0.08);
  add(B(0.06, 0.012, 0.1), steel, 0, 0.1, -0.08);
  const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.35, 0.2) });
  add(B(0.034, 0.03, 0.005), lensMat, 0, 0.135, -0.152);
  // energy cell (glows, pulses when firing)
  const crystalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.4, 2.0) });
  const crystal = add(B(0.03, 0.06, 0.16), crystalMat, 0.048, -0.005, 0.12);
  add(B(0.036, 0.075, 0.02), steel, 0.046, -0.005, 0.2); add(B(0.036, 0.075, 0.02), steel, 0.046, -0.005, 0.04);
  // magazine behind the grip (bullpup), trigger guard, grip
  add(B(0.06, 0.16, 0.07), graphiteL, 0, -0.13, 0.17, -0.12, 0, 0);
  add(B(0.064, 0.03, 0.074), shell, 0, -0.21, 0.18, -0.12, 0, 0);
  add(B(0.05, 0.14, 0.055), rubber, 0, -0.12, -0.04, 0.32, 0, 0);
  add(B(0.03, 0.012, 0.11), graphite, 0, -0.07, -0.11);
  // decals: a white stripe and a small cyan status light
  add(B(0.093, 0.012, 0.09), M('#e8e6e0'), 0, 0.085, 0.12);
  const led = add(B(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.5, 1.2) }), -0.046, 0.03, -0.02);
  // gloved hands + armoured sleeve
  const cloth = { metalness: 0, roughness: 0.85 };
  const glove = M('#30343a', cloth), sleeve = M('#5b6470', cloth), pad = M('#c86a26', { metalness: 0.1, roughness: 0.6 });
  const hand = new THREE.Group(); hand.userData.hands = true; g.add(hand);
  const h1 = new THREE.Mesh(B(0.09, 0.1, 0.1), glove); h1.position.set(0.0, -0.13, -0.04); hand.add(h1);
  const sl = new THREE.Mesh(B(0.12, 0.12, 0.34), sleeve); sl.position.set(0.04, -0.2, 0.16); sl.rotation.x = -0.35; hand.add(sl);
  const sp = new THREE.Mesh(B(0.13, 0.04, 0.12), pad); sp.position.set(0.04, -0.14, 0.12); sp.rotation.x = -0.35; hand.add(sp);
  const fore = new THREE.Group(); fore.userData.hands = true; g.add(fore);
  const h2 = new THREE.Mesh(B(0.1, 0.07, 0.12), glove); h2.position.set(-0.03, -0.06, -0.42); fore.add(h2);
  const sl2 = new THREE.Mesh(B(0.11, 0.11, 0.4), sleeve); sl2.position.set(-0.16, -0.15, -0.25); sl2.rotation.set(-0.2, -0.6, 0); fore.add(sl2);
  return { group: g, crystal, crystalMat, core, coreMat, led, muzzle: new THREE.Vector3(0, 0.0, -0.86) };
}

// Gloved hands for custom weapon models: right hand around the grip, left hand under the fore-end.
export function gloves(grip, fore) {
  const g = new THREE.Group(); g.userData.hands = true;
  const M = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const cloth = M('#2b2f36'), plate = M('#c98a1e', 0.55), sleeve = M('#39414c');
  const add = (p, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); p.add(m); return m; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  const right = new THREE.Group(); right.position.copy(grip); g.add(right);
  add(right, cap(0.05, 0.07), cloth, 0.03, 0.0, 0.05, 0.3, 0, 0).scale.set(0.8, 1, 0.9);   // palm behind the grip
  for (let i = 0; i < 4; i++) {
    add(right, cap(0.018, 0.075), cloth, 0.058, 0.055 - i * 0.037, -0.015 + i * 0.008, Math.PI / 2 + 0.1, 0, 0);
    add(right, cap(0.017, 0.07), cloth, 0.0, 0.055 - i * 0.037, -0.062 + i * 0.008, 0, 0, Math.PI / 2);
    add(right, cap(0.016, 0.03), cloth, -0.055, 0.055 - i * 0.037, -0.04 + i * 0.008, Math.PI / 2, 0, 0);
  }
  add(right, cap(0.019, 0.07), cloth, -0.05, 0.08, 0.03, Math.PI / 2 - 0.2, 0, 0);           // thumb
  add(right, new THREE.CylinderGeometry(0.055, 0.075, 0.42, 14), sleeve, 0.075, -0.13, 0.25, -1.05, 0, -0.15);
  add(right, new THREE.CylinderGeometry(0.063, 0.066, 0.05, 14), plate, 0.045, -0.055, 0.105, -1.05, 0, -0.15);
  const left = new THREE.Group(); left.position.copy(fore); g.add(left);
  add(left, cap(0.045, 0.08), cloth, -0.01, -0.035, 0, Math.PI / 2, 0, 0).scale.set(1.25, 1, 0.75);
  for (let i = 0; i < 4; i++) add(left, cap(0.018, 0.06), cloth, 0.066, 0.01, -0.06 + i * 0.038, 0, 0, 0.12);
  add(left, cap(0.02, 0.06), cloth, -0.07, 0.012, -0.03, 0.5, 0, -0.15);
  add(left, new THREE.CylinderGeometry(0.055, 0.1, 1.1, 14), sleeve, -0.28, -0.326, 0.457, -1.0, 0, -0.45);
  add(left, new THREE.CylinderGeometry(0.062, 0.066, 0.05, 14), plate, -0.055, -0.075, 0.075, -1.0, 0, -0.45);
  return g;
}

