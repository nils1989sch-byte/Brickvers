// HUD: unit frames, hotbar, quest tracker, minimap, nameplates, floating text, dialogs.
import * as THREE from 'three';
import { HALF, H, N, RES, VILLAGE, streamZ, dirtAt } from './world.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ICONS = {
  bolt: '<svg viewBox="0 0 32 32"><defs><radialGradient id="gb" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#d8ffb0"/><stop offset="1" stop-color="#2f7a2a"/></radialGradient></defs><rect width="32" height="32" rx="4" fill="#173018"/><path d="M6 26 22 10" stroke="#6b4426" stroke-width="3" stroke-linecap="round"/><path d="M12 22l-2-5M16 18l-1-5M19 14l-1-4" stroke="#8a5a32" stroke-width="1.6" stroke-linecap="round"/><circle cx="24" cy="8" r="5" fill="url(#gb)"/></svg>',
  root: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#1d2a12"/><path d="M6 28c2-8 8-8 6-16M16 28c0-7 6-9 3-18M26 28c-2-7-8-7-5-14" stroke="#7fd65a" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 12l3-2M19 10l-3-2M21 14l3-1" stroke="#c5f59a" stroke-width="1.6" stroke-linecap="round"/></svg>',
  heal: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#14301f"/><path d="M16 26C6 19 6 11 11 9c3-1 5 1 5 3 0-2 2-4 5-3 5 2 5 10-5 17z" fill="#62d87a" stroke="#c8ffd0" stroke-width="1.2"/><path d="M16 12v9M12 16.5h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  burst: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#3a2a0c"/><circle cx="16" cy="16" r="6" fill="#ffd45a"/><g stroke="#ffe9a0" stroke-width="2" stroke-linecap="round"><path d="M16 3v4M16 25v4M3 16h4M25 16h4M7 7l3 3M22 22l3 3M25 7l-3 3M7 25l3-3"/></g></svg>',
};

export class UI {
  constructor(game) {
    this.game = game;
    this.dialogOpen = false;
    this.plates = new Map();
    this.floats = [];
    this.bannerT = 0;
    this.mini = $('mini').getContext('2d');
    this.baseMap = this.makeBaseMap();
    this.logEls = [];
  }

  buildHotbar(spells, onUse) {
    $('slots').innerHTML = spells.map((s, i) => `<div class="slot" id="slot${i}" title="${esc(s.name)}: ${esc(s.desc)}"><span class="key">${i + 1}</span>${ICONS[s.id]}<span class="cost">${s.cost}</span><div class="cd"></div><div class="cdn"></div></div>`).join('');
    spells.forEach((s, i) => {
      const el = $('slot' + i);
      const fire = (e) => { e.preventDefault(); e.stopPropagation(); onUse(i); };
      el.addEventListener('touchstart', fire, { passive: false });
      el.addEventListener('mousedown', fire);
    });
  }

  updateHotbar(spells, player, gcd) {
    spells.forEach((s, i) => {
      const el = $('slot' + i);
      const rem = Math.max(s.cdLeft, s.id === 'bolt' ? gcd : 0);
      const total = s.id === 'bolt' ? Math.max(s.cd, 0.6) : s.cd;
      el.querySelector('.cd').style.setProperty('--p', rem > 0 ? (rem / total * 100).toFixed(1) + '%' : '0%');
      el.querySelector('.cdn').textContent = rem > 1 ? Math.ceil(rem) : '';
      el.classList.toggle('oom', player.mp < s.cost);
      if (s.flash > 0) { s.flash -= 1 / 60; el.classList.add('flash'); } else el.classList.remove('flash');
    });
  }

  setPlayer(p) {
    $('pHp').style.width = (p.hp / p.maxHp * 100) + '%';
    $('pMp').style.width = (p.mp / p.maxMp * 100) + '%';
    $('pHpT').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    $('pMpT').textContent = `${Math.floor(p.mp)} / ${p.maxMp}`;
    $('pLvl').textContent = p.level;
    $('xp').style.width = (p.xp / p.xpToNext() * 100) + '%';
  }

  setTarget(t) {
    const tf = $('tf');
    if (!t) { tf.style.display = 'none'; return; }
    tf.style.display = 'flex';
    tf.classList.toggle('elite', !!t.def?.elite);
    $('tName').textContent = t.name + (t.def?.elite ? ' (Elite)' : '');
    $('tLvl').textContent = t.level ?? '';
    $('tHp').style.width = (t.hp / t.maxHp * 100) + '%';
    $('tHpT').textContent = t.alive ? `${Math.ceil(t.hp)} / ${t.maxHp}` : 'Tot';
  }

  log(text, cls = '') {
    const box = $('log');
    const d = document.createElement('div');
    d.className = cls; d.textContent = text;
    box.appendChild(d);
    this.logEls.push({ el: d, t: 9 });
    while (box.children.length > 7) { box.removeChild(box.firstChild); this.logEls.shift(); }
  }

  banner(a, b = '', dur = 3) {
    $('b1').textContent = a; $('b2').textContent = b;
    $('banner').classList.add('on'); this.bannerT = dur;
  }

  prompt(html) {
    const p = $('prompt');
    if (!html) { p.style.display = 'none'; return; }
    p.style.display = 'block';
    if (p.dataset.h !== html) { p.innerHTML = html; p.dataset.h = html; }
  }

  quests(list) {
    const html = list.map((q) => `<div class="q ${q.ready ? 'ready' : ''}"><div class="t">${esc(q.title)}</div><div class="o">${esc(q.obj)}</div></div>`).join('');
    const el = $('qList');
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }

  dialog(d) {
    const el = $('dialog');
    if (!d) { el.style.display = 'none'; this.dialogOpen = false; return; }
    this.dialogOpen = true;
    el.style.display = 'block';
    $('dName').textContent = d.name; $('dSub').textContent = d.sub || '';
    $('dText').textContent = d.text; $('dRew').textContent = d.reward || '';
    const btns = $('dBtns'); btns.innerHTML = '';
    for (const b of d.buttons) {
      const e = document.createElement('button');
      e.textContent = b.label; if (b.alt) e.className = 'alt';
      e.addEventListener('click', (ev) => { ev.stopPropagation(); b.fn(); });
      btns.appendChild(e);
    }
    if (document.pointerLockElement) document.exitPointerLock();
  }

  float(text, world, cls = '') {
    const e = document.createElement('div');
    e.className = 'ft ' + cls; e.textContent = text;
    $('plates').appendChild(e);
    this.floats.push({ e, p: world.clone(), t: 0, dx: (Math.random() - 0.5) * 30 });
  }

  // ---------- per-frame ----------
  frame(dt, camera, units) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').classList.remove('on'); }
    for (const l of this.logEls) { l.t -= dt; l.el.style.opacity = l.t < 0 ? 0 : Math.min(1, l.t / 2); }
    const W = innerWidth, Hh = innerHeight;
    const v = new THREE.Vector3();
    const seen = new Set();
    for (const u of units) {
      v.copy(u.pos); v.y = u.plateY; v.project(camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      seen.add(u.key);
      let el = this.plates.get(u.key);
      if (!el) {
        el = document.createElement('div'); el.className = 'plate';
        el.innerHTML = '<span class="pn"></span><small></small><div class="pb"><i></i></div>';
        $('plates').appendChild(el); this.plates.set(u.key, el);
      }
      el.className = 'plate ' + u.cls + (u.sel ? ' sel' : '');
      const pn = el.firstChild; if (pn.textContent !== u.name) pn.textContent = u.name;
      const sm = el.children[1]; if (sm.textContent !== (u.sub || '')) sm.textContent = u.sub || '';
      sm.style.display = u.sub ? 'block' : 'none';
      const pb = el.children[2]; pb.style.display = u.hp != null ? 'block' : 'none';
      if (u.hp != null) pb.firstChild.style.width = (u.hp * 100).toFixed(1) + '%';
      el.style.left = ((v.x * 0.5 + 0.5) * W).toFixed(1) + 'px';
      el.style.top = ((-v.y * 0.5 + 0.5) * Hh).toFixed(1) + 'px';
      el.style.opacity = u.alpha.toFixed(2);
    }
    for (const [k, el] of this.plates) if (!seen.has(k)) { el.remove(); this.plates.delete(k); }
    // floating combat text
    this.floats = this.floats.filter((f) => {
      f.t += dt;
      v.copy(f.p); v.y += f.t * 1.2; v.project(camera);
      if (f.t > 1.3 || v.z > 1) { f.e.remove(); return false; }
      f.e.style.left = ((v.x * 0.5 + 0.5) * W + f.dx * f.t).toFixed(1) + 'px';
      f.e.style.top = ((-v.y * 0.5 + 0.5) * Hh).toFixed(1) + 'px';
      f.e.style.opacity = Math.min(1, (1.3 - f.t) * 3).toFixed(2);
      f.e.style.scale = (1 + Math.max(0, 0.25 - f.t) * 2).toFixed(2);
      return true;
    });
  }

  makeBaseMap() {
    const S = 480; // 1px per metre
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const wx = -HALF + x, wz = -HALF + y;
      const i = Math.min(N - 1, Math.round((wx + HALF) / RES)), j = Math.min(N - 1, Math.round((wz + HALF) / RES));
      const h = H[j * N + i];
      let r = 96 + h * 2.2, gg = 112 + h * 1.6, b = 52 + h * 0.8;
      const d = dirtAt(wx, wz);
      if (d > 0.3) { r = 170; gg = 136; b = 92; }
      if (Math.abs(wz - streamZ(wx)) < 3.5) { r = 70; gg = 130; b = 170; }
      const k = (y * S + x) * 4;
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // village ring + houses hint
    g.strokeStyle = '#5a3a20'; g.lineWidth = 2;
    g.beginPath(); g.arc(VILLAGE.x + HALF, VILLAGE.z + HALF, VILLAGE.r, 0, Math.PI * 2); g.stroke();
    return c;
  }

  drawMinimap(player, dots) {
    const g = this.mini, S = 300, scale = 2.4; // px per metre on the 300px canvas
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
    g.imageSmoothingEnabled = false;
    const sx = player.pos.x + HALF, sz = player.pos.z + HALF;
    const span = S / scale;
    g.drawImage(this.baseMap, sx - span / 2, sz - span / 2, span, span, 0, 0, S, S);
    for (const d of dots) {
      const x = S / 2 + (d.x - player.pos.x) * scale, y = S / 2 + (d.z - player.pos.z) * scale;
      if (d.icon) {
        g.font = '800 30px Alegreya Sans'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 5; g.strokeStyle = '#3a2405'; g.strokeText(d.icon, x, y); g.fillStyle = '#ffd23a'; g.fillText(d.icon, x, y);
      } else {
        g.fillStyle = d.c; g.beginPath(); g.arc(x, y, d.r || 5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5; g.stroke();
      }
    }
    // player arrow
    g.translate(S / 2, S / 2); g.rotate(-player.yaw);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker
    g.fillStyle = '#ffe9a0'; g.font = '800 22px Cinzel'; g.textAlign = 'center'; g.fillText('N', S / 2, 22);
  }
}
