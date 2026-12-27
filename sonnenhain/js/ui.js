// HUD: unit frames, hotbar, quest tracker, minimap, nameplates, floating text, dialogs.
import * as THREE from 'three';
import { VILLAGE } from './world.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ICONS = {
  bolt: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#10222c"/><path d="M5 20h14l4-3h4v-3h-6l-3-2H9l-4 3z" fill="#d36d27"/><path d="M9 20l-1 5h3l1-5" fill="#2a2d33"/><circle cx="27" cy="15.5" r="2.4" fill="#ffc46a"/><path d="M27 15.5H31" stroke="#fff0d0" stroke-width="1.4"/></svg>',
  root: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#122230"/><ellipse cx="16" cy="24" rx="10" ry="3" fill="none" stroke="#7fe6ff" stroke-width="1.6"/><ellipse cx="16" cy="16" rx="8" ry="2.4" fill="none" stroke="#7fe6ff" stroke-width="1.4" opacity=".8"/><ellipse cx="16" cy="9" rx="6" ry="1.8" fill="none" stroke="#7fe6ff" stroke-width="1.2" opacity=".6"/><path d="M8 24V9M24 24V9" stroke="#bff4ff" stroke-width="1" opacity=".5"/></svg>',
  heal: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#11291f"/><path d="M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7z" fill="#5fe0a0" stroke="#d8ffe8" stroke-width="1.2"/><g fill="#d8ffe8"><circle cx="7" cy="8" r="1"/><circle cx="25" cy="25" r="1"/><circle cx="26" cy="7" r=".8"/></g></svg>',
  burst: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#2e1a0c"/><circle cx="16" cy="16" r="4" fill="#ffb15a"/><circle cx="16" cy="16" r="8" fill="none" stroke="#ff9a3a" stroke-width="1.8"/><circle cx="16" cy="16" r="12" fill="none" stroke="#ffd2a0" stroke-width="1.2" opacity=".7"/></svg>',
};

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

  buildHotbar(spells, onUse, onRelease) {
    $('slots').innerHTML = spells.map((s, i) => `<div class="slot" id="slot${i}" title="${esc(s.name)}: ${esc(s.desc)}"><span class="key">${i + 1}</span>${ICONS[s.id]}<span class="cost">${s.cost}</span><div class="cd"></div><div class="cdn"></div></div>`).join('');
    spells.forEach((s, i) => {
      const el = $('slot' + i);
      const fire = (e) => { e.preventDefault(); e.stopPropagation(); onUse(i); };
      el.addEventListener('touchstart', fire, { passive: false });
      el.addEventListener('mousedown', fire);
      for (const ev of ['touchend', 'touchcancel', 'mouseup']) el.addEventListener(ev, onRelease);
    });
  }

  updateHotbar(spells, player, gun) {
    const ammo = gun.reloading ? 'lädt …' : `${gun.mag} / ${gun.size}`;
    if (ammo !== this.ammo) { this.ammo = ammo; $('ammo').textContent = ammo; $('ammo').classList.toggle('low', gun.mag <= 6); $('slot0').querySelector('.cost').textContent = gun.mag; }
    spells.forEach((s, i) => {
      const el = $('slot' + i);
      const rem = Math.max(s.cdLeft, s.id === 'bolt' ? gun.reloadT : 0);
      const total = s.id === 'bolt' ? 1.7 : s.cd;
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

  drawMinimap(player, dots) {
    const g = this.mini, S = 300, scale = 2.4; // px per metre on the 300px canvas
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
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
