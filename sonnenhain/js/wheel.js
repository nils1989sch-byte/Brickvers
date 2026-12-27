// Quick menu: a holographic wheel. Hold the key, move the mouse to a sector, release to choose.
import * as THREE from 'three';

const NS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);
const pt = (r, a) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
const sector = (r0, r1, a0, a1) => `M${pt(r0, a0)} L${pt(r1, a0)} A${r1} ${r1} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`;

// Side view of a weapon model as a white silhouette with shading, for the HUD and the wheel.
export function weaponIcon(renderer, group, w = 360, h = 150) {
  const scene = new THREE.Scene(), g = new THREE.Group();
  for (const c of group.children) if (!c.userData.hands) { const k = c.clone(); k.traverse((o) => { o.visible = !(o.isMesh && o.material.transparent); o.frustumCulled = false; }); g.add(k); }
  scene.add(g); scene.overrideMaterial = new THREE.MeshNormalMaterial();
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const half = Math.max(s.z / 2, (s.y / 2) * w / h) * 1.04, cam = new THREE.OrthographicCamera(-half, half, half * h / w, -half * h / w, 0.1, 10);
  cam.position.set(c.x + 4, c.y, c.z); cam.lookAt(c);
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), col = renderer.getClearColor(new THREE.Color()).clone(), a = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  renderer.setRenderTarget(null); renderer.setClearColor(col, a); rt.dispose(); scene.overrideMaterial.dispose();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), im = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const q = ((h - 1 - j) * w + i) * 4, o = (j * w + i) * 4, l = 0.45 + 0.55 * Math.max(0, px[q + 1] / 127 - 1) + 0.25 * (px[q + 2] / 255);
    im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.min(255, 255 * l); im.data[o + 3] = px[q + 3];
  }
  x.putImageData(im, 0, 0);
  return cv.toDataURL();
}

export class Wheel {
  // items(): [{ id, name, sub, state, icon (svg markup) | img (data url), off, active, run }]
  constructor(audio, items) { this.audio = audio; this.items = items; this.open = false; this.v = { x: 0, y: 0 }; this.sel = -1; }
  show() {
    if (this.open) return;
    this.open = true; this.v.x = this.v.y = 0; this.sel = -1; this.list = this.items();
    const n = this.list.length, step = Math.PI * 2 / n, gap = 0.022;
    let s = '';
    this.list.forEach((it, i) => {
      const a = i * step, r = 178, x = Math.sin(a) * r, y = -Math.cos(a) * r;
      s += `<g class="sec${it.active ? ' active' : ''}${it.off ? ' off' : ''}" data-i="${i}"><path class="face" d="${sector(118, 236, a - step / 2 + gap, a + step / 2 - gap)}"/><path class="rim" d="${sector(240, 246, a - step / 2 + gap, a + step / 2 - gap)}"/>`
        + (it.img ? `<image href="${it.img}" x="${x - 50}" y="${y - 24}" width="100" height="42"/>` : `<svg x="${x - 19}" y="${y - 25}" width="38" height="38" viewBox="0 0 32 32">${it.icon}</svg>`)
        + `<text x="${x}" y="${y + 32}">${it.short || it.name}</text></g>`;
    });
    let ticks = ''; for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; ticks += `M${pt(256, a)}L${pt(i % 5 ? 260 : 267, a)}`; }
    $('wheelSvg').innerHTML = `<g class="spin"><path class="ticks" d="${ticks}"/></g><circle class="thin" r="110"/><circle class="dash" r="102"/>${s}<path id="wheelPtr" class="ptr" d="M0 -112 l7 12 h-14z"/>`;
    $('wheel').classList.add('on'); this.paint(); this.audio.wheel(true);
  }
  move(dx, dy) {
    const v = this.v; v.x += dx; v.y += dy;
    const l = Math.hypot(v.x, v.y); if (l > 110) { v.x *= 110 / l; v.y *= 110 / l; }
    this.point(l > 26 ? Math.atan2(v.x, -v.y) : null);
  }
  point(a) {
    const n = this.list.length, s = a === null ? -1 : ((Math.round(a / (Math.PI * 2 / n)) % n) + n) % n;
    const ptr = $('wheelPtr'); if (ptr) { ptr.style.opacity = a === null ? 0 : 1; if (a !== null) ptr.setAttribute('transform', `rotate(${a * 180 / Math.PI})`); }
    if (s !== this.sel) { this.sel = s; this.paint(); if (s >= 0) this.audio.tick(); }
  }
  paint() {
    document.querySelectorAll('#wheelSvg .sec').forEach((e, i) => e.classList.toggle('sel', i === this.sel));
    const it = this.list[this.sel] || this.list.find((q) => q.active);
    $('wheelName').textContent = it.name; $('wheelSub').textContent = it.sub || ''; $('wheelState').textContent = it.state || '';
    const im = $('wheelImg'); im.style.display = it.img ? 'block' : 'none'; if (it.img) im.src = it.img;
  }
  close(run = true) {
    if (!this.open) return;
    this.open = false; $('wheel').classList.remove('on');
    const it = this.list[this.sel];
    if (run && it) { this.audio.wheel(false); if (!it.off) it.run(); }
  }
}
