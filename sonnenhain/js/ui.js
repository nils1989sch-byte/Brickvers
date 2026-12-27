// HUD: unit frames, hotbar, quest tracker, minimap, nameplates, floating text, dialogs.
import * as THREE from 'three';
import { VILLAGE } from './world.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const line = (d) => `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">${d}</g>`;
export const ICONS = {
  root: line('<ellipse cx="16" cy="25" rx="11" ry="3"/><ellipse cx="16" cy="16" rx="8" ry="2.4"/><ellipse cx="16" cy="8" rx="5" ry="1.6"/>'),
  heal: line('<path d="M12 5h8v7h7v8h-7v7h-8v-7H5v-8h7z"/>'),
  burst: line('<circle cx="16" cy="16" r="4" fill="currentColor"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6M6 6l4 4M22 22l4 4M26 6l-4 4M10 22l-4 4"/>'),
  lamp: line('<path d="M4 12h9l6-4v16l-6-4H4z"/><path d="M24 11l4-2M24 16h5M24 21l4 2"/>'),
  iso: line('<path d="M16 4l11 6v12l-11 6-11-6V10z"/><path d="M5 10l11 6 11-6M16 16v12"/>'),
};
const svg = (id) => `<svg viewBox="0 0 32 32">${ICONS[id]}</svg>`;

export class UI {
  constructor(game) {
    this.game = game;
    this.dialogOpen = false;
    this.plates = new Map();
    this.floats = [];
    this.bannerT = 0;
    this.mini = $('mini').getContext('2d');
    this.logEls = [];
  }

  buildHotbar(spells, onUse) {
    $('slots').innerHTML = spells.map((s, i) => `<div class="slot" id="slot${i}" title="${esc(s.name)}: ${esc(s.desc)}"><div class="cd"></div>${svg(s.id)}<span class="key">${i + 2}</span><span class="cost">${s.cost}</span><div class="cdn"></div></div>`).join('');
    spells.forEach((s, i) => {
      const fire = (e) => { e.preventDefault(); e.stopPropagation(); onUse(i); };
      $('slot' + i).addEventListener('touchstart', fire, { passive: false });
      $('slot' + i).addEventListener('mousedown', fire);
    });
  }

  updateHotbar(spells, player) {
    spells.forEach((s, i) => {
      const el = $('slot' + i), rem = s.cdLeft;
      el.querySelector('.cd').style.setProperty('--p', rem > 0 ? (rem / s.cd * 100).toFixed(1) + '%' : '0%');
      el.querySelector('.cdn').textContent = rem > 0 ? Math.ceil(rem) : '';
      el.classList.toggle('busy', rem > 0);
      el.classList.toggle('oom', player.mp < s.cost);
      if (s.flash > 0) { s.flash -= 1 / 60; el.classList.add('flash'); } else el.classList.remove('flash');
    });
  }

  weapons(gun, icons) {
    const key = gun.slots.map((s) => s.mag).join() + gun.def.id + gun.reloading + (icons ? 1 : 0);
    if (key === this.armKey) return; this.armKey = key;
    $('armList').innerHTML = gun.slots.map((s) => {
      const on = s === gun.cur, n = String(s.mag).padStart(3, '0');
      return `<div class="arm${on ? ' on' : ''}${s.mag <= s.def.mag * 0.2 ? ' low' : ''}">${icons ? `<img src="${icons[s.def.id]}" alt="">` : '<i></i>'}<span>${on && gun.reloading ? '– – –' : n}${on ? `<small>${gun.reloading ? 'lädt nach' : '/ ' + s.def.mag}</small>` : ''}</span></div>`;
    }).join('');
    $('armName').textContent = gun.def.name; $('armKind').textContent = gun.def.kind;
    $('fireBtn').textContent = gun.reloading ? '…' : gun.mag;
  }

  crosshair(px) { const v = Math.round(px) + 'px'; if (v !== this.gap) { this.gap = v; $('cross').style.setProperty('--g', v); } }

  clock(text, phase, weather) { const k = text + phase + weather; if (k !== this.clk) { this.clk = k; $('clock').textContent = text; $('phase').textContent = weather ? phase + ' · ' + weather : phase; } }

  // heading strip with bearings and markers: [{ x, z, c, label }]
  compass(player, marks) {
    const cv = $('compass'), g = this.cg || (this.cg = cv.getContext('2d')), H = cv.height, want = Math.max(300, cv.clientWidth * 2); if (cv.width !== want) cv.width = want;
    const W = cv.width, span = W < 800 ? 90 : 150;
    const head = ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360, X = (deg) => W / 2 + ((deg - head + 540) % 360 - 180) / span * W;
    g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 4;
    const NAMES = { 0: 'N', 45: 'NO', 90: 'O', 135: 'SO', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = 0; d < 360; d += 3) {
      const x = X(d); if (x < 0 || x > W) continue;
      const big = d % 15 === 0; g.globalAlpha = Math.min(1, Math.min(x, W - x) / 140);
      g.fillStyle = '#f3f6f7'; g.fillRect(x - 1, 0, 2.4, big ? 36 : 22);
      if (Math.abs(x - W / 2) < 105) continue;
      if (NAMES[d]) { g.font = '600 26px "Martian Mono", monospace'; g.fillText(NAMES[d], x, 76); }
      else if (big) { g.fillStyle = 'rgba(243,246,247,.6)'; g.font = '400 15px "Martian Mono", monospace'; g.fillText(d, x, 72); }
    }
    g.globalAlpha = 1;
    const near = NAMES[Math.round(head / 45) % 8 * 45];
    g.fillStyle = '#f3f6f7'; g.font = '700 28px "Martian Mono", monospace'; g.fillText(`${near} ${String(Math.round(head) % 360).padStart(3, '0')}`, W / 2, 78);
    g.fillRect(W / 2 - 98, 46, 2.4, 40); g.fillRect(W / 2 + 96, 46, 2.4, 40);
    for (const m of marks) {
      const dx = m.x - player.pos.x, dz = m.z - player.pos.z, x = X((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360);
      if (x < 6 || x > W - 6) continue;
      g.globalAlpha = Math.min(1, Math.min(x, W - x) / 100); g.fillStyle = m.c;
      g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 9, 52); g.lineTo(x, 64); g.lineTo(x - 9, 52); g.fill();
      if (m.label && Math.abs(x - W / 2) > 105) { g.font = '500 15px "Martian Mono", monospace'; g.fillText(m.label, x, 94); }
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }

  setPlayer(p) {
    $('pHp').style.width = (p.hp / p.maxHp * 100) + '%';
    $('pMp').style.width = (p.mp / p.maxMp * 100) + '%';
    $('pHpT').textContent = Math.ceil(p.hp); $('vitals').classList.toggle('low', p.hp < p.maxHp * 0.3);
    $('pMpT').textContent = Math.floor(p.mp);
    $('pLvl').textContent = p.level;
    $('xp').style.width = (p.xp / p.xpToNext() * 100) + '%';
  }

  setTarget(t) {
    const tf = $('tf');
    if (!t) { tf.style.display = 'none'; return; }
    tf.style.display = 'block';
    tf.classList.toggle('elite', !!t.def?.elite);
    $('tName').textContent = t.name + (t.def?.elite ? ' (Elite)' : '');
    $('tLvl').textContent = t.level ? 'ST ' + t.level : '';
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
    const html = list.map((q, i) => `<div class="q ${q.ready ? 'ready' : ''}${i ? ' minor' : ''}"><div class="ic"></div><div><div class="t">${esc(q.title)}</div>${q.need && !q.ready ? `<div class="p"><i style="width:${q.count / q.need * 100}%"></i><b>${q.count}/${q.need}</b></div>` : ''}<div class="o">${esc(q.obj)}</div></div></div>`).join('');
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

  drawMinimap(player, dots) {
    const g = this.mini, S = 300, scale = 2.4; // px per metre on the 300px canvas
    g.save();
    g.clearRect(0, 0, S, S);
    g.imageSmoothingEnabled = false;
    // terrain colours come from the rolling ground field (1 px per metre)
    const f = this.game.field, span = S / scale;
    g.fillStyle = '#3c4a2a'; g.fillRect(0, 0, S, S);
    if (f && f.ready) g.drawImage(f.mapCanvas, player.pos.x - f.ox - span / 2, player.pos.z - f.oz - span / 2, span, span, 0, 0, S, S);
    // village wall
    g.strokeStyle = '#5a3a20'; g.lineWidth = 4;
    g.beginPath(); g.arc(S / 2 + (VILLAGE.x - player.pos.x) * scale, S / 2 + (VILLAGE.z - player.pos.z) * scale, VILLAGE.r * scale, 0, Math.PI * 2); g.stroke();
    for (const d of dots) {
      const x = S / 2 + (d.x - player.pos.x) * scale, y = S / 2 + (d.z - player.pos.z) * scale;
      if (d.icon) {
        g.font = '800 30px "Martian Mono"'; g.textAlign = 'center'; g.textBaseline = 'middle';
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
    g.fillStyle = '#c5f82a'; g.font = '700 20px "Martian Mono"'; g.textAlign = 'center'; g.fillText('N', S / 2, 22);
  }
}
