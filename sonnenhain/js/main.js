import * as THREE from 'three';
import * as W from './world.js';
import { Birds } from './sky.js';
import { SUN_DIR, HORIZON, DayCycle } from './engine/sky.js';
import { WorkerPool } from './engine/workerPool.js';
import { ChunkManager } from './engine/chunks.js';
import { GroundField } from './engine/groundField.js';
import { ScatterRenderer } from './engine/scatterRender.js';
import { Megastructures } from './engine/megastructures.js';
import { WaterSystem } from './engine/water.js';
import { GLOBAL } from './engine/shared.js';
import { Grass, Flowers, MAX_PUSHERS } from './vegetation.js';
import { buildVillage } from './village.js';
import { Gun } from './gun.js';
import { Weather, WEATHER_KINDS } from './engine/weather.js';
import { TopDown } from './topdown.js';
import { Wheel, weaponIcon } from './wheel.js';
import { Creature, Villager, questMarker } from './creatures.js';
import { Particles, Motes } from './fx.js';
import { Pipeline } from './post.js';
import { Input, Player } from './player.js';
import { UI, ICONS } from './ui.js';
import { Audio } from './audio.js';
import { mulberry32 } from './noise.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'sonnenhain-save-v1';

const SPELLS = [
  { id: 'root', name: 'Stasisfeld', desc: 'Ein Stasisfeld hält das Ziel 4 Sekunden fest.', cost: 18, cd: 10 },
  { id: 'heal', name: 'Nanoheilung', desc: 'Medi-Naniten heilen 45 % deines Lebens.', cost: 25, cd: 8 },
  { id: 'burst', name: 'Impulswelle', desc: 'Eine Druckwelle trifft alle Gegner im Umkreis.', cost: 32, cd: 12 },
];

const MEGA_NAMES = { horizon: 'Horizon', corona: 'Corona', orbit: 'Orbit', monolith: 'Monolith' };
const COL = {
  green: new THREE.Color(0.45, 1.7, 2.8), leaf: new THREE.Color(0.2, 0.8, 1.8), gold: new THREE.Color(2.6, 1.3, 0.45),
  white: new THREE.Color(1.6, 1.6, 1.4), heal: new THREE.Color(0.5, 2.2, 1.4), purple: new THREE.Color(1.4, 0.6, 2.0), ember: new THREE.Color(2.4, 1.0, 0.3),
};

class Game {
  constructor(saved) {
    this.saved = saved || {};
    // settings v2: sharper default image on desktop (older saves had the coarse default)
    const old = this.saved.settings && this.saved.settings.v === 2 ? this.saved.settings : Object.assign({}, this.saved.settings || {}, { pixel: null, quality: null });
    this.settings = Object.assign({ pixel: null, rays: true, quality: null, sound: true, sens: 1, time: 'cycle', weather: 'auto', tilt: true }, old, { v: 2 });
    this.canvas = $('game');
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 wird benötigt.');
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer = renderer;
    this.touch = matchMedia('(pointer: coarse)').matches;
    if (this.settings.quality == null) this.settings.quality = this.touch ? 'low' : 'high';
    if (this.settings.pixel == null) this.settings.pixel = this.touch ? 'medium' : 'fine';
    if (this.touch) document.body.classList.add('touch');

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.00052);
    this.scene.fog.color = HORIZON; // follows the time of day
    this.scene.background = HORIZON;
    this.time = 0;
    this.started = false;
    this.audio = new Audio();
    this.audio.setMuted(!this.settings.sound);

    this.buildWorld();
    this.player = new Player();
    this.gun = new Gun(this);
    this.top = new TopDown(this);
    this.lamp = new THREE.SpotLight('#e8f2ff', 0, 60, 0.46, 0.55, 1.4); this.lampOn = false;
    this.scene.add(this.lamp, this.lamp.target);
    // reflections for the (metal) weapon view model
    import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
      const pm = new THREE.PMREMGenerator(renderer);
      this.player.viewScene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
    }).catch(() => {});
    // a custom weapon model, if assets/weapon.glb exists
    this.player.loadWeapon(new URL('../assets/weapon.glb', import.meta.url).href).then(() => { // silhouettes for HUD and quick menu, once all models are there
      this.icons = Object.fromEntries(Object.entries(this.player.arsenal).map(([id, w]) => [id, weaponIcon(renderer, w.group)]));
      this.top.holding = null;
    });
    this.weather = new Weather(this.scene, { drops: this.touch ? 3500 : 9000, audio: this.audio, fx: this.fx, groundAt: (x, z) => this.groundAt(x, z), waterLevel: this.water.level, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    this.weather.mode = this.settings.weather;
    this.pipeline = new Pipeline(renderer);
    this.pipeline.godRays = this.pipeline.volumetric = this.settings.rays;
    this.input = new Input(this.canvas);
    this.input.sens = 0.0022 * this.settings.sens;
    this.input.onTap = (x, y) => this.tapSelect(x, y);
    this.ui = new UI(this);
    this.spells = SPELLS.map((s) => ({ ...s, cdLeft: 0, flash: 0 }));
    this.ui.buildHotbar(this.spells, (i) => this.cast(i));
    this.wheel = new Wheel(this.audio, () => this.wheelItems());
    this.target = null;
    this.combatT = 99;
    this.zone = '';
    this.setupQuests();
    this.restore();
    this.bindUI();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.ui.log('Landung bestätigt. Willkommen im Ährenland.', 'gold');
    this.ui.setPlayer(this.player);
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------------- world ----------------
  buildWorld() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight('#bcd0f0', '#6e6038', 1.0); s.add(this.hemi);
    const sun = new THREE.DirectionalLight('#ffeed2', 2.5);
    sun.castShadow = true;
    const sm = this.touch ? 1024 : 4096;
    sun.shadow.mapSize.set(sm, sm);
    this.shadowSpan = 64;
    const sc = sun.shadow.camera; sc.left = -this.shadowSpan; sc.right = this.shadowSpan; sc.top = this.shadowSpan; sc.bottom = -this.shadowSpan; sc.near = 1; sc.far = 700;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
    s.add(sun); s.add(sun.target);
    this.sun = sun;

    // sky, sun, moon and clouds
    this.cycle = new DayCycle(this.renderer, s);
    this.cycle.mode = this.settings.time;
    if (this.saved.hours != null) this.cycle.hours = this.saved.hours;

    // infinite terrain: worker pool -> chunks (LOD rings + far layer), objects, ground field
    const threads = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    this.pool = new WorkerPool(threads, W.SEED);
    this.field = new GroundField(this.pool);
    this.water = new WaterSystem(W.SEA);
    this.scatter = new ScatterRenderer(s, 64, this.settings.quality === 'high' ? 1 : 0);
    this.mega = new Megastructures(s, W.gen, new URL('../assets/structures/', import.meta.url).href);
    W.setDynamicColliders((x, z) => { const a = this.scatter.collidersNear(x, z), b = this.mega.collidersNear(x, z, this.playerMoves); return b.length ? a.concat(b) : a; });
    this.chunks = new ChunkManager(s, this.pool, this.scatter, this.water, this.settings.quality === 'high' ? 6 : 4);
    this.village = buildVillage(s);
    this.buildVegetation();
    this.birds = new Birds(s);
    this.fx = new Particles(s);
    this.motes = new Motes(s, this.touch ? 90 : 150);

    // creatures
    this.creatures = [];
    const rng = mulberry32(2024);
    const bearHomes = [[22, 38], [-50, 44], [62, 66], [-92, -18], [104, 34], [-34, 122], [88, 118], [-120, 96], [40, 150]];
    const boarHomes = [[-24, 70], [70, 20], [120, -50], [-70, -60], [-150, 10], [150, 70], [-80, 150], [10, 120], [100, -100], [-110, -120]];
    let seed = 1;
    for (const [x, z] of bearHomes) this.creatures.push(new Creature('bear', new THREE.Vector3(x, W.heightAt(x, z), z), s, seed++));
    for (const [x, z] of boarHomes) this.creatures.push(new Creature('boar', new THREE.Vector3(x, W.heightAt(x, z), z), s, seed++));
    this.elite = new Creature('elite', new THREE.Vector3(150, W.heightAt(150, -24), -24), s, 999);
    this.creatures.push(this.elite);
    for (const c of this.creatures) { c.pos.y = this.groundAt(c.pos.x, c.pos.z); c.yaw = rng() * 6; }

    // villagers
    const v = this.village;
    this.elder = new Villager(s, v.elderSpot, { name: 'Kommandant Bram', title: 'Leiter des Außenpostens', beard: true, hair: '#e8e4dc', tunic: '#3c4654', trim: '#d36d27', pants: '#2a2d33', skin: '#d8a47c', yaw: Math.PI });
    this.healer = new Villager(s, v.healerSpot, { name: 'Linde', title: 'Medikerin', tunic: '#e6e3dc', trim: '#3c8a86', pants: '#5b6470', hair: '#7a4a2a', yaw: Math.PI });
    const vc = new THREE.Vector3(W.VILLAGE.x, 0, W.VILLAGE.z);
    this.villagers = [this.elder, this.healer,
      new Villager(s, vc.clone().add(new THREE.Vector3(-8, 0, 10)), { name: 'Hanna', tunic: '#d36d27', trim: '#2a2d33', pants: '#3a3f47', hair: '#d8a040', route: [vc.clone().add(new THREE.Vector3(-8, 0, 10)), vc.clone().add(new THREE.Vector3(8, 0, 12)), vc.clone().add(new THREE.Vector3(10, 0, -12)), vc.clone().add(new THREE.Vector3(-10, 0, -10))] }),
      new Villager(s, vc.clone().add(new THREE.Vector3(12, 0, 3)), { name: 'Händler Otto', tunic: '#5b6470', trim: '#d9a92e', pants: '#2a2d33', hat: '#2a2d33', hair: '#4a3020', beard: true, yaw: -2.2 }),
      new Villager(s, vc.clone().add(new THREE.Vector3(-3, 0, 36)), { name: 'Wachposten Ulf', tunic: '#2f3a48', trim: '#d9a92e', pants: '#22252a', hair: '#3a2a1a', beard: true, yaw: 0, scale: 1.08 }),
    ];
    this.elder.marker = questMarker(); s.add(this.elder.marker);
    this.healer.marker = questMarker(); s.add(this.healer.marker);

    // herb nodes (foxglove clusters to gather)
    this.herbs = [];
    const herbGeo = new THREE.Group();
    const herbRng = mulberry32(77);
    let tries = 0;
    while (this.herbs.length < 14 && tries++ < 2000) {
      const x = (herbRng() - 0.5) * 360, z = (herbRng() - 0.2) * 300;
      if (W.pathDist(x, z) < 4 || W.inWater(x, z) || W.flowersAt(x, z) < 0.15 || Math.abs(z - W.streamZ(x)) < 8 || Math.hypot(x - W.VILLAGE.x, z - W.VILLAGE.z) < W.VILLAGE.r + 8) continue;
      if (this.herbs.some((h) => h.pos.distanceTo(new THREE.Vector3(x, h.pos.y, z)) < 25)) continue;
      const g = new THREE.Group();
      const stem = new THREE.MeshLambertMaterial({ color: '#3f7a2a', flatShading: true });
      const bell = new THREE.MeshLambertMaterial({ color: '#b25ad8', emissive: '#3a1050', flatShading: true });
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7, r = k ? 0.3 : 0;
        const h = 0.9 + herbRng() * 0.5;
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), stem); st.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); g.add(st);
        for (let b = 0; b < 4; b++) { const bm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), bell); bm.position.set(Math.cos(a) * r + (b % 2 ? 0.08 : -0.08), h * 0.45 + b * h * 0.13, Math.sin(a) * r); g.add(bm); }
      }
      g.position.set(x, W.heightAt(x, z), z);
      g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      s.add(g);
      this.herbs.push({ g, pos: g.position.clone(), down: 0 });
    }
  }

  buildVegetation() {
    if (this.grass) { this.scene.remove(this.grass.mesh); this.grass.mesh.geometry.dispose(); this.scene.remove(this.flowers.mesh); this.flowers.mesh.geometry.dispose(); }
    const q = this.settings.quality === 'high' ? 1 : 0;
    this.grass = new Grass(this.field, SUN_DIR, q);
    this.flowers = new Flowers(this.field, SUN_DIR, q);
    this.scene.add(this.grass.mesh, this.flowers.mesh);
  }

  groundAt(x, z) { return Math.max(W.heightAt(x, z), this.village.bridgeHeight(x, z)); }
  // ground for the player: terrain, bridge or the floor of a building
  floorAt(p) { const f = this.mega.floorAt(p); return f > -Infinity ? f : this.groundAt(p.x, p.z); }
  movePlayer(p, r) { this.playerMoves = true; W.collide(p, r); this.playerMoves = false; this.mega.pushOut(p); }
  inWater(x, z) { return this.village.bridgeHeight(x, z) === -Infinity && W.inWater(x, z); }
  collide(p, r) { W.collide(p, r); }
  isBlocked(p) { return Math.hypot(p.x - W.VILLAGE.x, p.z - W.VILLAGE.z) < W.VILLAGE.r + 5 || (W.riverMask(p.x) > 0 && Math.abs(p.z - W.streamZ(p.x)) < 5) || W.inWater(p.x, p.z); }

  // ---------------- quests ----------------
  setupQuests() {
    this.quests = {
      bears: { state: 'available', count: 0, need: 4, giver: 'elder', title: 'Ein Bär zu viel', xp: 360 },
      herbs: { state: 'available', count: 0, need: 6, giver: 'healer', title: 'Glimmkraut-Proben', xp: 260 },
      elite: { state: 'locked', count: 0, need: 1, giver: 'elder', title: 'Graufell der Hauer', xp: 600 },
    };
  }
  questObjective(k) {
    const q = this.quests[k];
    if (q.state === 'ready') return `Kehre zu ${q.giver === 'elder' ? 'Ältestem Bram' : 'Linde'} zurück`;
    if (k === 'bears') return 'Wildbären südlich des Bachs erlegen';
    if (k === 'herbs') return 'Glimmkraut im hohen Gras sammeln';
    return 'Erlege Graufell bei den Graufelsen im Osten';
  }
  refreshQuests() {
    const list = [];
    for (const k of Object.keys(this.quests)) {
      const q = this.quests[k];
      if (q.state === 'active' || q.state === 'ready') list.push({ title: q.title, obj: this.questObjective(k), count: q.count, need: q.need > 1 ? q.need : 0, ready: q.state === 'ready' });
    }
    if (!list.length) {
      const any = Object.values(this.quests).some((q) => q.state === 'available');
      list.push(any ? { title: 'Ankunft', obj: 'Folge dem Pfad über die Brücke zum Außenposten und sprich mit den Leuten mit „!“' } : { title: 'Frei', obj: 'Das Ährenland gehört dir. Erkunde es!' });
    }
    this.ui.quests(list);
    // markers
    const mark = (giver) => {
      const qs = Object.values(this.quests).filter((q) => q.giver === giver);
      if (qs.some((q) => q.state === 'ready')) return '?';
      if (qs.some((q) => q.state === 'available')) return '!';
      return null;
    };
    this.elder.marker.userData.set(mark('elder'));
    this.healer.marker.userData.set(mark('healer'));
  }
  progress(k, n = 1) {
    const q = this.quests[k];
    if (q.state !== 'active') return;
    q.count = Math.min(q.need, q.count + n);
    this.ui.log(`${q.title}: ${q.count}/${q.need}`, 'gold');
    if (q.count >= q.need) { q.state = 'ready'; this.ui.banner('Aufgabe erfüllt', q.title, 2.6); this.audio.quest(); }
    this.refreshQuests(); this.save();
  }

  talk(npc) {
    const close = () => { this.ui.dialog(null); this.relock(); };
    const accept = (k) => () => { this.quests[k].state = 'active'; this.ui.log(`Neue Aufgabe: ${this.quests[k].title}`, 'gold'); this.audio.quest(); this.refreshQuests(); this.save(); close(); };
    const turnIn = (k) => () => { const q = this.quests[k]; q.state = 'done'; this.gainXp(q.xp); if (k === 'bears') this.quests.elite.state = 'available'; this.ui.banner('Belohnung erhalten', `${q.title} · +${q.xp} EP`, 2.8); this.audio.quest(); this.refreshQuests(); this.save(); close(); };
    const Q = this.quests;
    let d;
    if (npc === this.elder) {
      if (Q.bears.state === 'ready') d = { text: 'Die Felder sind wieder sicher für unsere Vermessungstrupps. Du hast eine ruhige Hand mit dem Gewehr, Kundschafterin. Danke.', reward: `Belohnung: ${Q.bears.xp} EP`, buttons: [{ label: 'Belohnung annehmen', fn: turnIn('bears') }] };
      else if (Q.elite.state === 'ready') d = { text: 'Graufell ist gefallen? Das kommt ins Logbuch des Außenpostens. Ab heute bist du hier keine Neue mehr.', reward: `Belohnung: ${Q.elite.xp} EP`, buttons: [{ label: 'Belohnung annehmen', fn: turnIn('elite') }] };
      else if (Q.bears.state === 'available') d = { text: 'Willkommen auf Sonnenhain, Kundschafterin. Seit der Sommer so heiß ist, kommen die Wildbären bis an den Bach und reißen unsere Messsonden um. Vertreibe vier von ihnen, bevor sie den Zaun erreichen.', reward: `Belohnung: ${Q.bears.xp} EP`, buttons: [{ label: 'Ich kümmere mich darum', fn: accept('bears') }, { label: 'Später', alt: true, fn: close }] };
      else if (Q.elite.state === 'available') d = { text: 'Bei den Graufelsen im Osten haust ein alter Keiler, Graufell. Er ist stärker als alles, was du bisher gesehen hast. Lade deine Naniten auf, bevor du gehst.', reward: `Belohnung: ${Q.elite.xp} EP`, buttons: [{ label: 'Ich stelle mich ihm', fn: accept('elite') }, { label: 'Noch nicht', alt: true, fn: close }] };
      else d = { text: Q.bears.state === 'active' ? 'Die Bären streifen durch das hohe Gras südlich des Bachs. Sei vorsichtig: Ein gereizter Bär schlägt hart zu.' : Q.elite.state === 'active' ? 'Graufell wartet im Osten, folge dem Pfad an den großen Felsen vorbei.' : 'Ruh dich aus. Und sieh dir den Zwillingsturm Horizon im Nordwesten an, wenn du Zeit hast. Niemand weiß, wer es gebaut hat.', buttons: [{ label: 'Leb wohl', fn: close }] };
      d.name = 'Ältester Bram'; d.sub = 'Dorfvorsteher von Sonnenhain';
    } else if (npc === this.healer) {
      if (Q.herbs.state === 'ready') d = { text: 'Perfekt, sechs saubere Proben! Aus dem Glimmkraut gewinnen wir die Grundstoffe für unsere Naniten. Hier, für deine Mühe.', reward: `Belohnung: ${Q.herbs.xp} EP`, buttons: [{ label: 'Belohnung annehmen', fn: turnIn('herbs') }] };
      else if (Q.herbs.state === 'available') d = { text: 'Kannst du mir helfen? Auf den Feldern wächst Glimmkraut, die großen violetten Büschel, die ein wenig glitzern. Bring mir sechs Proben, aber pass auf die Bären auf.', reward: `Belohnung: ${Q.herbs.xp} EP`, buttons: [{ label: 'Gern', fn: accept('herbs') }, { label: 'Später', alt: true, fn: close }] };
      else d = { text: Q.herbs.state === 'active' ? 'Die glitzernden violetten Büschel findest du überall auf den Wiesen. Drück E, wenn du davor stehst.' : 'Die Werte sind stabil. Hörst du den Bach? Auf der alten Erde gab es so etwas kaum noch.', buttons: [{ label: 'Bis bald', fn: close }] };
      d.name = 'Linde'; d.sub = 'Medikerin';
    } else {
      const lines = {
        'Hanna': 'Siehst du die roten Lichter im Nordosten? Das ist Corona. Der Turm leuchtet seit dreihundert Jahren, und niemand war je drin.',
        'Händler Otto': 'Energiezellen, Filter, Dosenbrot! Na ja, heute nur zum Anschauen. Der Versorgungsflug kommt erst morgen.',
        'Wachposten Ulf': 'Halt die Augen offen da draußen. Und wenn du Graufell siehst: Lauf. Oder auch nicht, du hast ja das Gewehr.',
      };
      d = { name: npc.name, sub: 'Kolonist', text: lines[npc.name] || 'Schöner Tag, nicht wahr?', buttons: [{ label: 'Tschüss', fn: close }] };
    }
    this.ui.dialog(d);
  }

  // ---------------- combat ----------------
  dmgMul() { return 1 + (this.player.level - 1) * 0.14; }

  wheelItems() {
    const G = this.gun, p = this.player, T = this.top;
    const ability = (i) => { const s = this.spells[i]; return { id: s.id, name: s.name, short: ['Stasis', 'Heilen', 'Impuls'][i], sub: s.desc, icon: ICONS[s.id], state: s.cdLeft > 0 ? `bereit in ${Math.ceil(s.cdLeft)} s` : `${s.cost} Energie`, off: s.cdLeft > 0 || p.mp < s.cost, run: () => this.cast(i) }; };
    const arm = (i) => { const w = G.slots[i], d = w.def; return { id: d.id, name: d.name, short: d.name.split(' ')[0], sub: d.kind, state: `${w.mag} / ${d.mag}`, img: this.icons?.[d.id], icon: ICONS.burst, active: w === G.cur, run: () => G.equip(d.id) }; };
    return [arm(0), arm(1), ability(1), ability(0), { id: 'iso', name: T.on ? 'Ego-Ansicht' : 'Iso-Ansicht', short: T.on ? 'Ego' : 'Iso', sub: 'Kamera wechseln', icon: ICONS.iso, run: () => this.toggleTop() },
      { id: 'lamp', name: 'Lampe', sub: this.lampOn ? 'ausschalten' : 'einschalten', icon: ICONS.lamp, run: () => this.toggleLamp() }, ability(2), arm(2)];
  }
  toggleTop() { this.top.toggle(); this.ui.log(this.top.on ? 'Iso-Ansicht. Maus zielt, Y/X dreht, Mausrad zoomt.' : 'Ego-Ansicht', 'sys'); }
  toggleLamp() { this.lampOn = !this.lampOn; this.audio.click(); }

  cast(i) {
    const s = this.spells[i], p = this.player;
    if (!this.started || !p.alive || this.ui.dialogOpen) return;
    if (s.cdLeft > 0) return;
    if (p.mp < s.cost) { this.ui.log('Nicht genug Energie.', 'warn'); return; }
    const tgt = this.target && this.target.alive ? this.target : null;
    if (s.id === 'root') {
      if (!tgt || tgt.pos.distanceTo(p.pos) > 36) { this.ui.log('Kein Ziel in Reichweite.', 'warn'); return; }
      tgt.rooted = 4;
      this.hurtCreature(tgt, 10 * this.dmgMul());
      const c = tgt.pos.clone();
      for (let k = 0; k < 40; k++) {
        const a = Math.random() * Math.PI * 2, r = tgt.radius * (0.6 + Math.random() * 0.6);
        this.fx.emit(new THREE.Vector3(c.x + Math.cos(a) * r, c.y + 0.1, c.z + Math.sin(a) * r), new THREE.Vector3(0, 1.5 + Math.random() * 2, 0), k % 3 ? COL.leaf : COL.green, 0.16, 1.2, { drag: 2 });
      }
      this.audio.root();
    } else if (s.id === 'heal') {
      const amt = Math.round(p.maxHp * 0.45);
      p.hp = Math.min(p.maxHp, p.hp + amt);
      this.ui.float('+' + amt, p.pos.clone().add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(p.camera.getWorldDirection(new THREE.Vector3()), 2), 'heal');
      for (let k = 0; k < 50; k++) {
        const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.9;
        this.fx.emit(new THREE.Vector3(p.pos.x + Math.cos(a) * r, p.pos.y + Math.random() * 0.5, p.pos.z + Math.sin(a) * r), new THREE.Vector3(0, 1.2 + Math.random() * 1.5, 0), COL.heal, 0.07, 1.4, { drag: 0.5 });
      }
      this.audio.heal();
    } else if (s.id === 'burst') {
      let c;
      if (tgt && tgt.pos.distanceTo(p.pos) < 32) c = tgt.pos.clone();
      else { const d = p.camera.getWorldDirection(new THREE.Vector3()); d.y = 0; d.normalize(); c = p.pos.clone().addScaledVector(d, 7); c.y = this.groundAt(c.x, c.z); }
      for (const cr of this.creatures) if (cr.alive && cr.pos.distanceTo(c) < 6.5 + cr.radius) this.hurtCreature(cr, (40 + Math.random() * 12) * this.dmgMul());
      for (let r = 0; r < 3; r++) this.fx.ring(c.clone().add(new THREE.Vector3(0, 0.3 + r * 0.25, 0)), COL.gold, 48, 6.5, 0.22, 0.6 + r * 0.1, { drag: 0.4, vy: 0.6 + r });
      this.fx.burst(c.clone().add(new THREE.Vector3(0, 1, 0)), COL.gold, 22, 7, 0.14, 0.7, { up: 0.6, drag: 1.5, alpha: 0.7 });
      for (let k = 0; k < 30; k++) this.fx.emit(c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)), new THREE.Vector3(0, 8 + Math.random() * 8, 0), COL.gold, 0.15, 0.9, { drag: 2 });
      this.flash = 0.35;
      this.audio.burst();
    }
    p.mp -= s.cost;
    s.cdLeft = s.cd; s.flash = 0.15;
    p.castAnim = 1;
    this.combatT = 0;
  }

  pickCreature(origin, dir, maxAngle, maxDist) {
    let best = null, bestScore = Infinity;
    const c = new THREE.Vector3();
    for (const cr of this.creatures) {
      if (!cr.alive) continue;
      cr.center(c);
      const to = c.sub(origin); const d = to.length();
      if (d > maxDist) continue;
      const ang = Math.acos(Math.min(1, to.dot(dir) / d));
      const tol = maxAngle + Math.atan(cr.radius * 1.2 / d);
      if (ang < tol && ang / tol < bestScore) { best = cr; bestScore = ang / tol; }
    }
    return best;
  }

  tapSelect(x, y) {
    if (!this.started || this.ui.dialogOpen) return;
    const ndc = new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.player.camera);
    const cr = this.pickCreature(ray.ray.origin, ray.ray.direction, 0.05, 70);
    if (cr) this.setTarget(cr);
    else {
      const npc = this.nearestNpc(6);
      if (npc) this.talk(npc);
    }
  }

  setTarget(c) { this.target = c; if (c) this.audio.click(); }
  cycleTarget() {
    const p = this.player, dir = p.camera.getWorldDirection(new THREE.Vector3());
    const cands = this.creatures.filter((c) => c.alive && c.pos.distanceTo(p.pos) < 45 && c.center().sub(p.camera.position).normalize().dot(dir) > 0.3)
      .sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    if (!cands.length) { this.setTarget(null); return; }
    const i = cands.indexOf(this.target);
    this.setTarget(cands[(i + 1) % cands.length]);
  }

  hurtCreature(cr, amount) {
    amount = Math.round(amount);
    const crit = Math.random() < 0.12;
    if (crit) amount = Math.round(amount * 1.6);
    cr.damage(amount, this);
    this.ui.float((crit ? '✶ ' : '') + amount, cr.headPos(), '');
    this.audio.hit();
    if (!this.target || !this.target.alive) this.setTarget(cr);
  }

  onKill(cr) {
    this.gainXp(cr.def.xp);
    this.ui.log(`${cr.name} wurde besiegt. +${cr.def.xp} EP`, 'good');
    this.ui.float(`+${cr.def.xp} EP`, cr.headPos().add(new THREE.Vector3(0, 0.5, 0)), 'xp');
    this.fx.burst(cr.center(), COL.leaf, 30, 4, 0.12, 1.2, { up: 0.8, drag: 1 });
    if (cr.kind === 'bear') this.progress('bears');
    if (cr.kind === 'elite') this.progress('elite');
    if (this.target === cr) setTimeout(() => { if (this.target === cr) this.setTarget(null); }, 1200);
  }

  hitPlayer(dmg, from) {
    const p = this.player;
    if (!p.alive) return;
    p.hp -= dmg; this.combatT = 0;
    this.hurt = 0.5;
    this.audio.hurt();
    this.ui.float('-' + dmg, p.camera.position.clone().addScaledVector(p.camera.getWorldDirection(new THREE.Vector3()), 2.2).add(new THREE.Vector3(0, -0.4, 0)), 'me');
    if (!this.target || !this.target.alive) this.setTarget(from);
    if (p.hp <= 0) {
      p.hp = 0; p.alive = false;
      $('dead').style.display = 'grid';
      if (document.pointerLockElement) document.exitPointerLock();
      for (const c of this.creatures) if (c.aggroed) { c.aggroed = false; c.state = 'return'; }
    }
  }

  revive() {
    const p = this.player;
    p.alive = true; p.hp = Math.round(p.maxHp * 0.7); p.mp = p.maxMp;
    p.pos.set(W.VILLAGE.x + 2, 0, W.VILLAGE.z + 2); p.pos.y = this.groundAt(p.pos.x, p.pos.z);
    p.vel.set(0, 0, 0);
    $('dead').style.display = 'none';
    this.relock();
  }

  gainXp(n) {
    const p = this.player;
    p.xp += n;
    while (p.xp >= p.xpToNext() && p.level < 20) {
      p.xp -= p.xpToNext(); p.level++;
      p.maxHp += 22; p.maxMp += 12; p.hp = p.maxHp; p.mp = p.maxMp;
      this.ui.banner(`Stufe ${p.level}`, 'Deine Ausrüstung wird neu kalibriert.', 3);
      this.ui.log(`Du hast Stufe ${p.level} erreicht!`, 'gold');
      this.audio.level();
      for (let k = 0; k < 80; k++) {
        const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 0.5;
        this.fx.emit(new THREE.Vector3(p.pos.x + Math.cos(a) * r, p.pos.y, p.pos.z + Math.sin(a) * r), new THREE.Vector3(0, 2 + Math.random() * 3, 0), k % 2 ? COL.gold : COL.white, 0.08, 1.6, { drag: 0.3 });
      }
    }
    this.save();
  }

  // ---------------- interaction ----------------
  nearestNpc(range) {
    let best = null, bd = range;
    for (const v of this.villagers) { const d = Math.hypot(v.pos.x - this.player.pos.x, v.pos.z - this.player.pos.z); if (d < bd) { bd = d; best = v; } }
    return best;
  }
  nearestHerb(range) {
    let best = null, bd = range;
    for (const h of this.herbs) { if (h.down > 0) continue; const d = Math.hypot(h.pos.x - this.player.pos.x, h.pos.z - this.player.pos.z); if (d < bd) { bd = d; best = h; } }
    return best;
  }
  interact() {
    if (!this.started || this.ui.dialogOpen || !this.player.alive) return;
    const npc = this.nearestNpc(4.2);
    if (npc) { this.talk(npc); return; }
    const h = this.nearestHerb(2.8);
    if (h) {
      h.down = 45; h.g.visible = false;
      this.fx.burst(h.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), COL.purple, 30, 3, 0.1, 1, { up: 0.6 });
      this.audio.pickup();
      if (this.quests.herbs.state === 'active') this.progress('herbs');
      else { this.ui.log('Glimmkraut-Probe genommen. Sie leuchtet schwach im Behälter.', 'sys'); this.gainXp(8); }
    }
  }

  // ---------------- save ----------------
  save() {
    const p = this.player;
    const data = {
      settings: this.settings, hours: +this.cycle.hours.toFixed(2),
      player: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), level: p.level, xp: p.xp, maxHp: p.maxHp, maxMp: p.maxMp },
      quests: Object.fromEntries(Object.entries(this.quests).map(([k, q]) => [k, { state: q.state, count: q.count }])),
    };
    this.snapshot = data;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }
  restore() {
    const p = this.player, s = this.saved;
    if (s.player) {
      p.pos.set(s.player.x, 0, s.player.z); p.yaw = s.player.yaw || 0;
      p.level = s.player.level || 1; p.xp = s.player.xp || 0; p.maxHp = s.player.maxHp || 120; p.maxMp = s.player.maxMp || 100;
      p.hp = p.maxHp; p.mp = p.maxMp;
    } else {
      p.pos.set(W.SPAWN.x, 0, W.SPAWN.z);
      p.yaw = Math.atan2(-(W.VILLAGE.x - W.SPAWN.x), -(W.VILLAGE.z - W.SPAWN.z)) + 0.42;
    }
    p.pitch = 0.04;
    p.pos.y = this.groundAt(p.pos.x, p.pos.z);
    if (s.quests) for (const [k, q] of Object.entries(s.quests)) if (this.quests[k]) Object.assign(this.quests[k], q);
    this.refreshQuests();
    this.save();
  }

  // ---------------- UI bindings ----------------
  bindUI() {
    $('playBtn').addEventListener('click', () => this.start());
    $('reviveBtn').addEventListener('click', () => this.revive());
    $('jumpBtn').addEventListener('touchstart', (e) => { e.preventDefault(); this.input.pressed.add('Jump'); }, { passive: false });
    $('aimBtn').addEventListener('touchstart', (e) => { e.preventDefault(); const k = this.input.keys; if (!k.delete('AimToggle')) k.add('AimToggle'); $('aimBtn').classList.toggle('on', k.has('AimToggle')); }, { passive: false });
    const F = $('fireBtn');
    F.addEventListener('touchstart', (e) => { e.preventDefault(); this.input.keys.add('HoldFire'); this.tapFire = true; }, { passive: false });
    for (const ev of ['touchend', 'touchcancel']) F.addEventListener(ev, () => this.input.keys.delete('HoldFire'));
    // quick menu on touch: open, slide or tap to a sector
    $('wheelBtn').addEventListener('touchstart', (e) => { e.preventDefault(); if (this.wheel.open) this.wheel.close(false); else this.wheel.show(); }, { passive: false });
    const point = (e) => { e.preventDefault(); const t = e.changedTouches[0], b = $('wheelSvg').getBoundingClientRect(), x = t.clientX - b.left - b.width / 2, y = t.clientY - b.top - b.height / 2; const l = Math.hypot(x, y); this.wheel.point(l > b.width * 0.12 && l < b.width * 0.6 ? Math.atan2(x, -y) : null); };
    $('wheel').addEventListener('touchstart', point, { passive: false }); $('wheel').addEventListener('touchmove', point, { passive: false });
    $('wheel').addEventListener('touchend', (e) => { e.preventDefault(); this.wheel.close(); }, { passive: false });
    $('tabBtn').addEventListener('touchstart', (e) => { e.preventDefault(); this.cycleTarget(); }, { passive: false });
    $('prompt').addEventListener('click', () => this.interact());
    $('prompt').addEventListener('touchstart', (e) => { e.preventDefault(); this.interact(); }, { passive: false });
    const openSettings = () => { $('settings').style.display = 'grid'; if (document.pointerLockElement) document.exitPointerLock(); this.syncSettings(); };
    $('menuBtn').addEventListener('click', openSettings);
    $('menuBtn').addEventListener('touchstart', (e) => { e.preventDefault(); openSettings(); }, { passive: false });
    $('closeSettings').addEventListener('click', () => { $('settings').style.display = 'none'; this.relock(); });
    $('resetBtn').addEventListener('click', () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } location.reload(); });
    const seg = (id, key, map) => {
      $(id).addEventListener('click', (e) => {
        const v = e.target.dataset?.v; if (!v) return;
        this.settings[key] = map ? map(v) : v; this.applySettings(key); this.syncSettings(); this.save();
      });
    };
    seg('optPixel', 'pixel'); seg('optRays', 'rays', (v) => v === 'on'); seg('optQuality', 'quality'); seg('optSound', 'sound', (v) => v === 'on'); seg('optTime', 'time'); seg('optWeather', 'weather'); seg('optTilt', 'tilt', (v) => v === 'on');
    $('optSens').addEventListener('input', (e) => { this.settings.sens = +e.target.value; this.applySettings('sens'); this.save(); });
    if (this.touch) $('keysHelp').textContent = 'Links ziehen: laufen · rechts wischen: umsehen · Feuer halten: schießen · Menü: Waffen, Fähigkeiten, Lampe, Iso-Ansicht';
  }
  syncSettings() {
    const s = this.settings;
    const set = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    set('optPixel', s.pixel); set('optRays', s.rays ? 'on' : 'off'); set('optQuality', s.quality); set('optSound', s.sound ? 'on' : 'off'); set('optTime', s.time); set('optWeather', s.weather); set('optTilt', s.tilt ? 'on' : 'off');
    $('optSens').value = s.sens;
  }
  applySettings(key) {
    const s = this.settings;
    if (key === 'pixel') this.resize();
    if (key === 'rays') this.pipeline.godRays = this.pipeline.volumetric = s.rays;
    if (key === 'quality') this.buildVegetation();
    if (key === 'sound') this.audio.setMuted(!s.sound);
    if (key === 'weather') this.weather.mode = s.weather;
    if (key === 'time') this.cycle.mode = s.time;
    if (key === 'sens') this.input.sens = 0.0022 * s.sens;
  }
  relock() { if (!this.touch && this.started && this.player.alive && !this.ui.dialogOpen) this.input.requestLock(); }

  start() {
    $('start').style.display = 'none';
    document.body.classList.remove('title');
    this.started = true;
    this.audio.start();
    this.relock();
    this.ui.banner('Ährenfeld', 'Der Außenposten Sonnenhain liegt im Norden, jenseits des Silberbachs', 4);
    this.refreshQuests();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const physW = innerWidth * dpr, physH = innerHeight * dpr;
    const targets = { fine: 760, medium: 480, coarse: 320 };
    const p = this.settings.pixel === 'off' ? Math.max(1, Math.round(dpr / 1.5)) : Math.max(1, Math.round(physW / targets[this.settings.pixel]));
    const w = Math.ceil(physW / p), h = Math.ceil(physH / p);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = (w * p / dpr) + 'px';
    this.canvas.style.height = (h * p / dpr) + 'px';
    this.canvas.style.imageRendering = this.settings.pixel === 'off' ? 'auto' : 'pixelated';
    this.pipeline.setSize(w, h);
    const cam = this.player.camera; cam.aspect = w / h; this.player.fov = cam.fov = w < h ? 82 : 68; cam.updateProjectionMatrix();
    this.player.viewCam.aspect = w / h; this.player.viewFov = this.player.viewCam.fov = w < h ? 80 : 55; this.player.viewCam.updateProjectionMatrix();
    this.top.camera.aspect = w / h; this.top.camera.fov = w < h ? 40 : 27; this.top.camera.updateProjectionMatrix();
    this.renderH = h; this.fx.setScale(h, cam.fov);
    this.motes.mat.size = Math.max(1, Math.round(h / 300));
  }

  // ---------------- main loop ----------------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.last) / 1000) * (this.wheel.open ? 0.22 : 1); // time slows while choosing
    this.last = now;
    this.time += dt;
    const t = this.time;
    const p = this.player, input = this.input;

    if (this.started) {
      // keys
      for (let i = 0; i < 3; i++) if (input.consume('Digit' + (i + 2))) this.cast(i);
      if (input.consume('Digit1')) this.gun.cycle();
      if (input.consume('Mouse0')) this.tapFire = true;
      if (input.scroll) { if (this.top.on) this.top.zoom(input.scroll * 4); else this.gun.cycle(Math.sign(input.scroll)); }
      if (input.consume('KeyV')) this.toggleTop();
      if (input.consume('KeyL')) this.toggleLamp();
      if (input.consume('KeyB')) { const K = WEATHER_KINDS, s = this.settings; s.weather = K[(K.indexOf(this.weather.kind) + 1) % K.length]; this.weather.mode = s.weather; this.ui.log('Wetter: ' + Weather.label(s.weather), 'sys'); this.save(); }
      if (input.consume('KeyN')) $('map').classList.toggle('on');
      if (this.top.on) { if (input.consume('KeyZ')) this.top.rotate(-1); if (input.consume('KeyX')) this.top.rotate(1); }
      // quick menu: hold Q, point, release
      if (input.keys.has('KeyQ') && !this.wheel.open && !this.wheelLock && p.alive && !this.ui.dialogOpen) this.wheel.show();
      if (!input.keys.has('KeyQ')) { this.wheelLock = false; if (this.wheel.open && !this.touch) this.wheel.close(); }
      if (this.wheel.open) {
        if (input.look.x || input.look.y) this.wheel.move(input.look.x / input.sens, input.look.y / input.sens);
        if (input.keys.has('Mouse2')) { this.wheel.close(false); this.wheelLock = true; }
        else if (this.tapFire) { this.wheel.close(); this.wheelLock = true; }
        input.look.x = input.look.y = 0; this.tapFire = false;
      }
      if (input.consume('Tab')) this.cycleTarget();
      if (input.consume('KeyR')) this.gun.reload();
      if (input.consume('KeyE') || input.consume('KeyF')) this.interact();
      if (input.consume('Escape')) { if (this.ui.dialogOpen) { this.ui.dialog(null); } else this.setTarget(null); }
      if (input.consume('KeyG')) { this.settings.rays = !this.settings.rays; this.applySettings('rays'); this.ui.log(`Lichtstrahlen ${this.settings.rays ? 'an' : 'aus'}`, 'sys'); this.save(); }
      if (input.consume('KeyM')) { this.settings.sound = !this.settings.sound; this.applySettings('sound'); this.save(); }
      if (this.top.on) this.top.steer(input, dt);
      p.update(dt, input, this);
      if (this.top.on) this.top.update(dt);
    } else {
      // title screen: slow look around from the spawn point
      p.yaw += Math.sin(t * 0.05) * dt * 0.02;
      p.update(dt, { look: { x: 0, y: 0 }, move: { x: 0, y: 0 }, keys: new Set(), consume: () => false, touch: false }, this);
    }
    input.endFrame();

    // cooldowns, regen
    for (const s of this.spells) s.cdLeft = Math.max(0, s.cdLeft - dt);
    this.combatT += dt;
    if (p.alive) {
      p.mp = Math.min(p.maxMp, p.mp + (this.combatT > 5 ? 9 : 3.5) * dt);
      if (this.combatT > 5) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.04 * dt);
    }

    // creatures, villagers
    for (const c of this.creatures) c.update(dt, this);
    for (const v of this.villagers) v.update(dt, this);
    for (const v of [this.elder, this.healer]) { v.marker.position.set(v.pos.x, v.pos.y + 2.75 + Math.sin(t * 2.5) * 0.08, v.pos.z); }
    for (const h of this.herbs) {
      if (h.down > 0) { h.down -= dt; if (h.down <= 0) h.g.visible = true; continue; }
      if (Math.random() < dt * 4 && h.pos.distanceTo(p.pos) < 60) this.fx.emit(h.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 1.2, (Math.random() - 0.5) * 0.8)), new THREE.Vector3(0, 0.4, 0), COL.purple, 0.06, 1.2, { drag: 0.2 });
    }

    // rifle
    const k = input.keys, canFire = this.started && p.alive && !this.ui.dialogOpen && !this.wheel.open;
    this.gun.update(dt, canFire && (this.tapFire || k.has('Mouse0') || k.has('HoldFire')));
    this.tapFire = false;

    // torch embers
    for (const f of this.village.flames) if (Math.random() < dt * 6) this.fx.emit(f, new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4), COL.ember, 0.06, 1.0, { drag: 0.5 });

    // interaction prompt
    if (this.started && p.alive && !this.ui.dialogOpen) {
      const npc = this.nearestNpc(4.2);
      const herb = !npc && this.nearestHerb(2.8);
      const k = this.touch ? '' : '<kbd>E</kbd>';
      this.ui.prompt(npc ? `${k}Sprechen mit ${npc.name}` : herb ? `${k}Probe nehmen` : '');
    } else this.ui.prompt('');

    // zone
    const zone = this.zoneAt(p.pos);
    if (zone !== this.zone) { if (this.zone && this.started) this.ui.banner(zone, '', 2.2); this.zone = zone; $('zone').textContent = zone; }

    // world updates
    this.updateWorld(dt, t);
    this.render();
    if (!this.worldReady) {
      const prog = this.chunks.progress(2);
      $('loading').textContent = `Landeanflug … ${Math.round(prog * 100)} %`;
      if (prog >= 1 && this.field.ready) { this.worldReady = true; $('loading').style.display = 'none'; }
    }

    // HUD
    this.hurt = Math.max(0, (this.hurt || 0) - dt);
    this.flash = Math.max(0, (this.flash || 0) - dt);
    this.pipeline.compMat.uniforms.uHurt.value = this.hurt * 1.6 + (p.alive ? Math.max(0, 0.35 - p.hp / p.maxHp) : 0.6);
    this.pipeline.compMat.uniforms.uExposure.value = 1 + this.flash * 1.2 + this.cycle.night * (this.top.on ? 1.1 : 0.45) * (1 - this.indoor);
    this.ui.setPlayer(p);
    if (this.target && !this.target.alive && this.target.deadT > 2) this.target = null;
    this.ui.setTarget(this.target);
    this.ui.updateHotbar(this.spells, p);
    this.ui.weapons(this.gun, this.icons);
    const h = this.cycle.hours;
    this.ui.clock(this.cycle.clock, h < 5 || h >= 21 ? 'Nacht' : h < 8 ? 'Morgen' : h < 17 ? 'Tag' : 'Abend', this.weather.name);
    const view = this.viewCamera;
    this.fx.setScale(this.renderH, view.fov);
    this.ui.crosshair(this.top.on ? 9 + this.gun.spread * 260 : 5 + Math.tan(this.gun.spread) / Math.tan(p.camera.fov * Math.PI / 360) * innerHeight / 2);
    $('cross').classList.toggle('aim', p.aim > 0.6 && !this.top.on);
    $('cross').classList.toggle('on', this.top.on ? !!this.top.hover : !!this.pickCreature(p.camera.position, p.camera.getWorldDirection(new THREE.Vector3()), p.aim > 0.5 ? 0.004 : 0.02, 150));
    this.ui.frame(dt, view, this.plateUnits());
    this.ui.compass(p, this.compassMarks());
    if ((this.frameN = (this.frameN || 0) + 1) % 3 === 0) {
      $('coords').textContent = `${Math.round(p.pos.x)}, ${Math.round(-p.pos.z)}`;
      if ($('map').classList.contains('on')) this.ui.drawMinimap(p, this.mapDots());
    }
    if (this.frameN % 120 === 0 && this.started) this.save();
  }

  zoneAt(p) {
    if (Math.hypot(p.x - W.VILLAGE.x, p.z - W.VILLAGE.z) < W.VILLAGE.r + 2) return 'Außenposten Sonnenhain';
    if (W.riverMask(p.x) > 0.3 && Math.abs(p.z - W.streamZ(p.x)) < 10) return 'Silberbach';
    if (p.x > 105 && p.x < 230 && p.z < 40 && p.z > -110) return 'Graufelsen';
    const room = this.mega.roomAt(p); if (room) return `${MEGA_NAMES[room.type]} · ${room.room}`;
    const m = this.mega.nearest(p.x, p.z);
    if (m && m.d < 70) return MEGA_NAMES[m.site.type];
    if (W.heightAt(p.x, p.z) < W.SEA + 0.6) return 'Küste';
    return W.biomeName(p.x, p.z);
  }

  plateUnits() {
    const p = this.player, out = [];
    for (const c of this.creatures) {
      if (!c.alive && c.deadT > 3) continue;
      const d = c.pos.distanceTo(p.pos);
      const show = d < 32 || c === this.target || c.aggroed;
      if (!show || d > 90) continue;
      out.push({ key: 'c' + c.id, pos: c.pos, plateY: c.pos.y + c.model.headY * c.scale + 0.35, name: `${c.name}`, sub: `Stufe ${c.level}${c.def.elite ? ' · Elite' : ''}`,
        hp: (c.hp < c.maxHp || c === this.target) ? c.hp / c.maxHp : null, cls: c.def.aggro > 0 ? 'hostile' : 'neutral', sel: c === this.target, alpha: d > 26 ? Math.max(0.35, 1 - (d - 26) / 30) : 1 });
    }
    for (const v of this.villagers) {
      const d = v.pos.distanceTo(p.pos);
      if (d > 22) continue;
      out.push({ key: 'v' + v.name, pos: v.pos, plateY: v.pos.y + 2.25 * (v.m.root.scale.y), name: v.name, sub: v.title ? `<${v.title}>`.replace(/[<>]/g, (m) => (m === '<' ? '‹' : '›')) : '', hp: null, cls: 'friend', sel: false, alpha: d > 15 ? 1 - (d - 15) / 8 : 1 });
    }
    return out;
  }

  get viewCamera() { return this.top.on ? this.top.camera : this.player.camera; }
  compassMarks() {
    const out = [];
    for (const e of this.mega.live.values()) if (Math.hypot(e.site.x - this.player.pos.x, e.site.z - this.player.pos.z) < 2200) out.push({ x: e.site.x, z: e.site.z, c: 'rgba(243,246,247,.75)', label: MEGA_NAMES[e.site.type].toUpperCase() });
    out.push({ x: W.VILLAGE.x, z: W.VILLAGE.z, c: '#c5f82a', label: 'POSTEN' });
    if (this.quests.elite.state === 'active' && this.elite.alive) out.push({ x: this.elite.pos.x, z: this.elite.pos.z, c: '#ff5038', label: 'GRAUFELL' });
    if (this.target?.alive) out.push({ x: this.target.pos.x, z: this.target.pos.z, c: '#ff5038' });
    return out;
  }

  mapDots() {
    const dots = [];
    for (const c of this.creatures) if (c.alive && c.pos.distanceTo(this.player.pos) < 80) dots.push({ x: c.pos.x, z: c.pos.z, c: c.def.elite ? '#ffb030' : c.def.aggro > 0 ? '#e0503a' : '#e8c040', r: c.def.elite ? 7 : 4.5 });
    for (const v of this.villagers) dots.push({ x: v.pos.x, z: v.pos.z, c: '#7ee05a', r: 3.5 });
    for (const v of [this.elder, this.healer]) if (v.marker.visible) dots.push({ x: v.pos.x, z: v.pos.z, icon: v.marker.userData.glyph });
    if (this.quests.herbs.state === 'active') for (const h of this.herbs) if (h.down <= 0) dots.push({ x: h.pos.x, z: h.pos.z, c: '#c070f0', r: 5 });
    if (this.quests.elite.state === 'active' && this.elite.alive) dots.push({ x: this.elite.pos.x, z: this.elite.pos.z, icon: '☠' });
    return dots;
  }

  updateWorld(dt, t) {
    const p = this.player, cam = p.camera, view = this.viewCamera, focus = this.top.on ? p.pos : cam.position;
    const C = this.cycle, inside = this.inside = this.mega.roomAt(p.pos);
    const shelter = [...this.mega.live.values()].find((e) => e.model.grid);
    if (shelter) GLOBAL.uShelter.value.set(shelter.site.x, shelter.site.z, 27.5, shelter.group.position.y + 60); else GLOBAL.uShelter.value.w = -1e6;
    const wx = this.weather;
    wx.update(dt, C.hours, p.pos, this.top.on ? p.pos : cam.position, view, this.renderH, !!inside);
    C.update(dt, wx); this.audio.night = C.night > 0.6;
    C.dome.position.copy(view.position);
    this.sun.color.copy(C.lightColor); this.sun.intensity = C.intensity;
    this.hemi.color.copy(C.sky); this.hemi.groundColor.copy(C.ground); this.hemi.intensity = 1.75;
    const env = C.environment(); if (env) this.mega.setEnvironment(env);
    this.indoor = (this.indoor ?? 0) + ((inside ? 1 : 0) - (this.indoor ?? 0)) * Math.min(1, dt * 4);
    this.water.shared.uSunColor.value.copy(C.lightColor).multiplyScalar(C.intensity / 2.5);
    const PU = this.pipeline.compMat.uniforms;
    PU.uRayColor.value.copy(C.lightColor).multiplyScalar(C.intensity / 2.5); PU.uVolColor.value.copy(C.lightColor).multiplyScalar(C.intensity / 2.5 * (1 - this.indoor * 0.5));
    // shadows follow the player (snapped to texels to avoid shimmer)
    const texel = this.shadowSpan * 2 / this.sun.shadow.mapSize.x;
    const cx = Math.round(p.pos.x / texel) * texel, cz = Math.round(p.pos.z / texel) * texel;
    this.sun.target.position.set(cx, p.pos.y, cz);
    this.sun.position.set(cx, p.pos.y, cz).addScaledVector(SUN_DIR, 350);
    this.sun.target.updateMatrixWorld();
    GLOBAL.uTime.value = t;
    // stream the world around the camera
    this.chunks.update(focus);
    this.field.update(focus, W.heightAt);
    this.scatter.rebuild();
    this.mega.update(focus, dt);
    this.water.update(cam, W.heightAt);
    const covered = this.field.covers(focus.x, focus.z, 44);
    this.grass.mesh.visible = this.flowers.mesh.visible = covered;
    // vegetation
    const pushers = [{ x: p.pos.x, z: p.pos.z, r: 1.2 }];
    const near = this.creatures.filter((c) => c.alive).map((c) => ({ c, d: c.pos.distanceToSquared(p.pos) })).sort((a, b) => a.d - b.d).slice(0, MAX_PUSHERS - 3);
    for (const { c } of near) pushers.push({ x: c.pos.x, z: c.pos.z, r: c.radius * 1.5 });
    for (const h of this.herbs) if (h.g.visible && pushers.length < MAX_PUSHERS && h.pos.distanceTo(p.pos) < 30) pushers.push({ x: h.pos.x, z: h.pos.z, r: 0.9 });
    for (const veg of [this.grass, this.flowers]) {
      const u = veg.uniforms;
      u.uCenter.value.set(focus.x, 0, focus.z);
      for (let i = 0; i < MAX_PUSHERS; i++) {
        const q = pushers[i];
        u.uPushers.value[i].set(q ? q.x : 0, 0, q ? q.z : 0, q ? q.r : 0);
      }
    }
    this.village.update(t);
    this.birds.update(dt, t, p.pos);
    this.motes.update(dt, t, p.pos, (x, z) => this.groundAt(x, z));
    this.fx.update(dt);
    // flashlight
    this.lamp.intensity += ((this.lampOn && p.alive ? 160 : 0) - this.lamp.intensity) * Math.min(1, dt * 14);
    this.lamp.position.copy(cam.position); this.lamp.position.y -= 0.25;
    this.lamp.target.position.copy(cam.position).addScaledVector(cam.getWorldDirection(new THREE.Vector3()), 10);
    // indoors: less bloom, no sun rays through the walls
    this.pipeline.bloomAmount = 0.35 - 0.2 * this.indoor; this.pipeline.volAmount = this.top.on ? 0.35 : 1;
    this.pipeline.tilt = this.top.on && this.settings.tilt;
    // view model light matches the surroundings
    p.viewSun.color.copy(C.lightColor); p.viewSun.intensity = (0.12 + 1.18 * C.intensity / 2.5) * (1 - this.indoor * 0.75);
    p.viewHemi.intensity = THREE.MathUtils.lerp((0.14 + 0.76 * C.day) * (1 - wx.now.dark * 0.4), 0.7, this.indoor) + wx.flash * 1.2 * (1 - this.indoor);
    p.viewScene.environmentIntensity = 1;
    p.viewSun.position.copy(SUN_DIR).applyQuaternion(cam.quaternion.clone().invert());
    this.audio.update(t, Math.pow(Math.sin(t * 0.9) * 0.5 + 0.5, 2));
  }

  render() {
    this.pipeline.render(this.scene, this.viewCamera, this.top.on ? null : this.player.viewScene, this.player.viewCam, SUN_DIR, this.sun, this.water);
  }
}

function boot(data) {
  let saved = data && Object.keys(data).length ? data : null;
  if (!saved) { try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { saved = null; } }
  try {
    const game = new Game(saved);
    window.claude?.hot?.snapshot?.(() => game.snapshot || {});
    window.__game = game;
  } catch (e) {
    console.error(e);
    $('loading').textContent = 'Dieses Gerät unterstützt WebGL2 leider nicht.';
  }
}

const hot = window.claude?.hot;
// yield a frame so the loading text can paint before the world is generated
requestAnimationFrame(() => setTimeout(() => (hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {})), 30));
