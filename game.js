import { THREE, TAU, clamp, lerp, riverZ, createStage, buildWorld, updateWorld } from './js/visuals.js';
import { createBar, createHeroModel, createMinionModel, createTowerModel, createCoreModel, createChampionModel, createSparkPool } from './js/models.js';

const $ = (id) => document.getElementById(id);
const ARENA = 27.4;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

/* ───────────── arena layout ───────────── */
const coreDefs = [{ team: 'blue', x: 0, z: 23.2 }, { team: 'red', x: 0, z: -23.2 }];
const towerDefs = [
  { team: 'blue', lane: 'mid', x: -2.6, z: 9.2 }, { team: 'blue', lane: 'west', x: -16.6, z: 11.4 }, { team: 'blue', lane: 'east', x: 16.6, z: 11.4 },
  { team: 'red', lane: 'mid', x: 2.6, z: -9.2 }, { team: 'red', lane: 'west', x: -16.6, z: -11.4 }, { team: 'red', lane: 'east', x: 16.6, z: -11.4 },
];
const laneBlue = {
  mid: [{ x: 0, z: 19.4 }, { x: 0, z: 14 }, { x: 0, z: 9 }, { x: 0, z: 4 }, { x: 0, z: 0 }, { x: 0, z: -4 }, { x: 0, z: -9 }, { x: 0, z: -14 }, { x: 0, z: -19.2 }],
  west: [{ x: -4, z: 20.2 }, { x: -9, z: 18.6 }, { x: -13.8, z: 15 }, { x: -14, z: 10 }, { x: -14, z: 5 }, { x: -14, z: 0 }, { x: -14, z: -5 }, { x: -14, z: -10 }, { x: -13.8, z: -15 }, { x: -9, z: -18.6 }, { x: -4, z: -20.2 }, { x: -1.2, z: -21.4 }],
  east: [{ x: 4, z: 20.2 }, { x: 9, z: 18.6 }, { x: 13.8, z: 15 }, { x: 14, z: 10 }, { x: 14, z: 5 }, { x: 14, z: 0 }, { x: 14, z: -5 }, { x: 14, z: -10 }, { x: 13.8, z: -15 }, { x: 9, z: -18.6 }, { x: 4, z: -20.2 }, { x: 1.2, z: -21.4 }],
};
const lanes = {};
for (const k of ['mid', 'west', 'east']) lanes[k] = { blue: laneBlue[k], red: [...laneBlue[k]].reverse() };
const visualLanes = [
  [{ x: 0, z: 25.5 }, { x: 0, z: 14 }, { x: 0, z: 5 }, { x: 0, z: 0 }, { x: 0, z: -5 }, { x: 0, z: -14 }, { x: 0, z: -25.5 }],
  [{ x: 0, z: 24 }, ...laneBlue.west, { x: 0, z: -24 }],
  [{ x: 0, z: 24 }, ...laneBlue.east, { x: 0, z: -24 }],
];
const TEAM_COLOR = { blue: 0x62f3ff, red: 0xff756c };
const TEAM_CSS = { blue: '#62f3ff', red: '#ff756c' };

/* ───────────── stage + world ───────────── */
let stage;
try {
  stage = createStage($('scene'));
} catch (err) {
  console.error(err);
  $('boot').innerHTML = '<span>WEBGL COULD NOT START</span><small style="letter-spacing:1px;color:#ffaaa4">Please enable hardware acceleration or try another browser.</small>';
  throw err;
}
const scene = stage.scene, T = stage.textures;
buildWorld(stage, { visualLanes, towerDefs, coreDefs });
const glowPool = createSparkPool(stage, T.glow, 380, 31);
const starPool = createSparkPool(stage, T.star, 180, 32);

/* ───────────── state ───────────── */
const state = {
  duration: 360, time: 360, elapsed: 0, gameOver: false, winner: null, endAt: 0, endSub: '', endCrest: '◆',
  paused: false, manualPause: false, helpOpen: false, wave: 0, waveTimer: 2.2,
  kills: { blue: 0, red: 0 }, shake: 0, hurt: 0, coreShieldNotice: -10, booted: false, startedAt: 0,
};
const player = {
  kind: 'player', team: 'blue', name: 'Lyra, the Riftblade', x: 0, z: 18.2, r: .72,
  hp: 220, maxHp: 220, alive: true, facing: Math.PI, respawnTimer: 0, invuln: 1.4,
  attackCd: 0, attackAnim: 0, castAnim: 0, hitFlash: 0, stun: 0, moving: false, dash: null,
  level: 1, xp: 0, xpNext: 90, gold: 0, kills: 0, atk: 24, speed: 6.85,
  cd: { q: 0, e: 0, r: 0, f: 0 }, maxCd: { q: 2.8, e: 5.5, r: 13, f: 22 },
};
const minions = [], champs = [], towers = [], cores = [], projectiles = [], zones = [], fx = [], echoes = [];

const hero = createHeroModel(stage);
scene.add(hero.root);
hero.root.position.set(player.x, 0, player.z);
const heroVisual = hero;
player.model = hero;

for (const def of coreDefs) {
  const model = createCoreModel(stage, def.team);
  model.root.position.set(def.x, 0, def.z); scene.add(model.root);
  const light = new THREE.PointLight(def.team === 'blue' ? 0x3edfff : 0xff5a49, 55, 19, 2);
  light.position.set(def.x, 4.6, def.z); scene.add(light);
  cores.push({ kind: 'core', team: def.team, x: def.x, z: def.z, r: 2.45, hp: 1000, maxHp: 1000, alive: true, hitFlash: 0, model, light, phase: def.team === 'blue' ? 0 : 1.7, charge: 0 });
}
for (const def of towerDefs) {
  const model = createTowerModel(stage, def.team);
  model.root.position.set(def.x, 0, def.z); scene.add(model.root);
  towers.push({ kind: 'tower', team: def.team, lane: def.lane, x: def.x, z: def.z, r: 1.5, hp: 390, maxHp: 390, alive: true, hitFlash: 0, model, cd: .8 + Math.random() * .5, charge: 0, phase: Math.random() * TAU });
}
const CHAMP_DEFS = [
  { name: 'Ember Adept', kind: 'adept', lane: 'mid', hp: 165, atk: 16, range: 5.2, speed: 4.15, respawn: 12, gold: 42, xp: 78 },
  { name: 'Crimson Reaver', kind: 'reaver', lane: 'west', hp: 230, atk: 18, range: 2.5, speed: 4.25, respawn: 12, gold: 38, xp: 72 },
  { name: 'Crimson Reaver', kind: 'reaver', lane: 'east', hp: 230, atk: 18, range: 2.5, speed: 4.25, respawn: 12, gold: 38, xp: 72 },
];
for (const def of CHAMP_DEFS) {
  const model = createChampionModel(stage, def.kind);
  const p0 = lanes[def.lane].red[0];
  const c = {
    kind: 'champ', team: 'red', def, x: p0.x + (Math.random() - .5) * 1.5, z: p0.z + 1.2 + Math.random(), r: def.kind === 'reaver' ? 1.0 : .9,
    hp: def.hp, maxHp: def.hp, alive: true, facing: 0, hitFlash: 0, stun: 0, attackCd: .5, attackAnim: 0, castAnim: 0,
    respawnTimer: 0, path: lanes[def.lane].red, pathIndex: 1, moving: false, model, phase: Math.random() * TAU,
  };
  scene.add(model.root); champs.push(c);
}

/* ───────────── input ───────────── */
const input = {
  keys: new Set(), mouse: { active: false, ndc: new THREE.Vector2(0, 0), down: false, x: 0, y: 0 },
  touchAttack: false, joy: { active: false, id: null, x: 0, y: 0, cx: 0, cy: 0, radius: 48 },
  aim: { x: 0, z: 0 }, hasAim: false,
};
const raycaster = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
const aimPoint = new THREE.Vector3(), ndc = new THREE.Vector2();

// Ground reticle for mouse aiming.
const reticle = new THREE.Group();
{
  const rm = new THREE.Mesh(new THREE.RingGeometry(.44, .56, 40), new THREE.MeshBasicMaterial({ color: 0x9ffaff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  rm.rotation.x = -Math.PI / 2; reticle.add(rm);
  const rp = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), new THREE.MeshBasicMaterial({ map: T.rune, color: 0x62f3ff, transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  rp.rotation.x = -Math.PI / 2; rp.position.y = -.01; reticle.add(rp); reticle.userData.rp = rp;
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xbefcff, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
  dot.scale.set(.8, .8, 1); reticle.add(dot);
  reticle.position.y = .09; reticle.visible = false; scene.add(reticle);
}

const joyEl = $('joystick'), stickEl = $('stick');
function resetInput() {
  input.keys.clear(); input.mouse.down = false; input.touchAttack = false;
  input.joy.active = false; input.joy.id = null; input.joy.x = 0; input.joy.y = 0; stickEl.style.transform = 'translate(0px,0px)';
}
function markTouch() { input.mouse.active = false; reticle.visible = false; }

joyEl.addEventListener('pointerdown', (e) => {
  e.preventDefault(); markTouch();
  const r = joyEl.getBoundingClientRect(); input.joy.cx = r.left + r.width / 2; input.joy.cy = r.top + r.height / 2; input.joy.radius = r.width * .39;
  input.joy.active = true; input.joy.id = e.pointerId;
  try { joyEl.setPointerCapture(e.pointerId); } catch (_) {}
  joyMove(e);
});
function joyMove(e) {
  if (!input.joy.active || e.pointerId !== input.joy.id) return;
  let dx = e.clientX - input.joy.cx, dy = e.clientY - input.joy.cy; const d = Math.hypot(dx, dy), max = input.joy.radius;
  if (d > max) { dx = dx / d * max; dy = dy / d * max; }
  input.joy.x = dx / max; input.joy.y = dy / max;
  stickEl.style.transform = `translate(${dx}px,${dy}px)`;
}
joyEl.addEventListener('pointermove', joyMove);
const joyEnd = (e) => { if (e.pointerId !== input.joy.id) return; input.joy.active = false; input.joy.id = null; input.joy.x = 0; input.joy.y = 0; stickEl.style.transform = 'translate(0px,0px)'; };
joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);

const canvas = $('scene');
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  input.mouse.x = e.clientX; input.mouse.y = e.clientY;
  input.mouse.ndc.set((e.clientX / stage.width) * 2 - 1, -(e.clientY / stage.height) * 2 + 1);
  input.mouse.active = true;
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') { markTouch(); return; }
  if (e.button !== 0) return;
  input.mouse.x = e.clientX; input.mouse.y = e.clientY;
  input.mouse.ndc.set((e.clientX / stage.width) * 2 - 1, -(e.clientY / stage.height) * 2 + 1);
  input.mouse.active = true; input.mouse.down = true;
  updateAimPoint();
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') { input.touchAttack = false; return; }
  if (e.button === 0) input.mouse.down = false;
});
window.addEventListener('pointercancel', () => { input.mouse.down = false; input.touchAttack = false; });
window.addEventListener('blur', () => { resetInput(); });

function updateAimPoint() {
  if (!input.mouse.active) { input.hasAim = false; return; }
  raycaster.setFromCamera(input.mouse.ndc, stage.camera);
  if (raycaster.ray.intersectPlane(aimPlane, aimPoint)) {
    input.aim.x = clamp(aimPoint.x, -28, 28); input.aim.z = clamp(aimPoint.z, -28, 28); input.hasAim = true;
  }
}

// Ability buttons: pointer events so they work uniformly for touch and mouse.
const abilityButtons = [...document.querySelectorAll('.ability')];
for (const btn of abilityButtons) {
  const ab = btn.dataset.ab;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); markTouch();
    btn.classList.add('pressed');
    if (ab === 'attack') { input.touchAttack = true; tryBasicAttack(); }
    else castAbility(ab);
    setTimeout(() => btn.classList.remove('pressed'), 110);
  });
  const release = () => { if (ab === 'attack') input.touchAttack = false; };
  btn.addEventListener('pointerup', release); btn.addEventListener('pointercancel', release); btn.addEventListener('pointerleave', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

window.addEventListener('keydown', (e) => {
  const c = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
  if (e.repeat) return;
  input.keys.add(c);
  if (c === 'KeyQ' || c === 'Digit1') castAbility('q');
  else if (c === 'KeyE' || c === 'Digit2') castAbility('e');
  else if (c === 'KeyR' || c === 'Digit3') castAbility('r');
  else if (c === 'KeyF' || c === 'Digit4') castAbility('f');
  else if (c === 'KeyH') toggleHelp();
  else if (c === 'KeyP' || c === 'Escape') { if (state.helpOpen) toggleHelp(false); else togglePause(); }
  else if (c === 'KeyM') toggleMute();
});
window.addEventListener('keyup', (e) => { input.keys.delete(e.code); });

/* ───────────── HUD helpers ───────────── */
const ui = {
  blueScore: $('blueScore'), redScore: $('redScore'), timer: $('timer'), objective: $('objective'),
  bluePips: $('bluePips'), redPips: $('redPips'), hpBar: $('hpBar'), hpText: $('hpText'), xpBar: $('xpBar'),
  levelBadge: $('levelBadge'), statAtk: $('statAtk'), statGold: $('statGold'), statKills: $('statKills'), statWave: $('statWave'),
  towerCount: $('towerCount'), hurt: $('hurt'), announce: $('announce'), announceTitle: $('announceTitle'), announceSub: $('announceSub'),
  toast: $('toast'), respawn: $('respawn'), respawnTitle: $('respawnTitle'), respawnText: $('respawnText'),
  controlsHint: $('controlsHint'), helpPanel: $('helpPanel'), gameover: $('gameover'),
};
for (const id of ['bluePips', 'redPips']) { let h = ''; for (let i = 0; i < 3; i++) h += '<i class="pip on"></i>'; ui[id].innerHTML = h; }
const cache = new Map();
function setText(el, v) { if (cache.get(el) !== v) { cache.set(el, v); el.textContent = v; } }
function setHtml(el, v) { if (cache.get(el) !== v) { cache.set(el, v); el.innerHTML = v; } }
function toggleClass(el, cls, on) { if (cache.get(el + cls) !== !!on) { cache.set(el + cls, !!on); el.classList.toggle(cls, !!on); } }

let announceTimer = 0, toastTimer = 0;
function announce(title, sub = '', tone = '', dur = 2000) {
  setText(ui.announceTitle, title); setText(ui.announceSub, sub);
  ui.announce.className = 'show ' + tone;
  clearTimeout(announceTimer); announceTimer = setTimeout(() => ui.announce.classList.remove('show'), dur);
}
function toast(text, dur = 1500) {
  setText(ui.toast, text); ui.toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), dur);
}
function floatText(x, y, z, text, cls = '') {
  const layer = $('damageText'); if (layer.childElementCount > 28) return;
  const p = stage.project(x, y, z); if (!p.visible || p.x < -60 || p.x > stage.width + 60 || p.y < -40 || p.y > stage.height + 40) return;
  const el = document.createElement('div'); el.className = 'dmg ' + cls; el.textContent = text;
  el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; layer.appendChild(el); setTimeout(() => el.remove(), 760);
}
function showHurt(strength = 1) { state.hurt = Math.min(1, state.hurt + strength); }
function addShake(v) { state.shake = Math.max(state.shake, v); }
function toggleHelp(force) {
  const open = force === undefined ? !state.helpOpen : force;
  state.helpOpen = open; ui.helpPanel.classList.toggle('open', open);
  resetInput();
}
$('helpToggle').addEventListener('click', (e) => { e.stopPropagation(); toggleHelp(); });
$('helpClose').addEventListener('click', () => toggleHelp(false));
function togglePause(force) {
  state.manualPause = force === undefined ? !state.manualPause : force; resetInput();
}
let muted = false;
function toggleMute() { muted = !muted; toast(muted ? 'Sound muted' : 'Sound on', 800); }

/* ───────────── targeting helpers ───────────── */
const isWarded = (team) => towers.some(t => t.team === team && t.alive);
const aliveOf = { blue: [], red: [] };
function gatherTargets() {
  aliveOf.blue.length = 0; aliveOf.red.length = 0;
  if (player.alive) aliveOf.blue.push(player);
  for (const m of minions) if (m.alive) aliveOf[m.team].push(m);
  for (const c of champs) if (c.alive) aliveOf[c.team].push(c);
  for (const t of towers) if (t.alive) aliveOf[t.team].push(t);
  for (const c of cores) if (c.alive) aliveOf[c.team].push(c);
}
function nearestEnemy(team, x, z, range, filter) {
  let best = null, bd = range;
  for (const e of (team === 'blue' ? aliveOf.red : aliveOf.blue)) {
    if (!e.alive) continue; if (filter && !filter(e)) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function aimFromFacing(range) {
  return { x: clamp(player.x + Math.sin(player.facing) * range, -28, 28), z: clamp(player.z + Math.cos(player.facing) * range, -28, 28) };
}
function abilityAim(range, preferDefense = false) {
  if (input.mouse.active && input.hasAim) {
    let dx = input.aim.x - player.x, dz = input.aim.z - player.z, d = Math.hypot(dx, dz);
    if (d > range) { dx = dx / d * range; dz = dz / d * range; }
    return { x: clamp(player.x + dx, -27.5, 27.5), z: clamp(player.z + dz, -27.5, 27.5) };
  }
  // Touch / keyboard-only: snap to the most useful nearby enemy.
  const t = nearestEnemy('blue', player.x, player.z, range + 2.2, e => !(e.kind === 'core' && isWarded('red')));
  if (t) {
    let dx = t.x - player.x, dz = t.z - player.z, d = Math.hypot(dx, dz) || 1;
    if (d > range) { dx = dx / d * range; dz = dz / d * range; }
    return { x: clamp(player.x + dx, -27.5, 27.5), z: clamp(player.z + dz, -27.5, 27.5) };
  }
  return aimFromFacing(range * .72);
}
function currentMove() {
  let x = 0, z = 0; const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) z -= 1; if (k.has('KeyS') || k.has('ArrowDown')) z += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1; if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
  x += input.joy.x; z += input.joy.y;
  const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  return { x, z, len: Math.min(1, l) };
}

/* ───────────── visual effects helpers ───────────── */
const HIT_COL = {
  blue: [0x62f3ff, 0xbefcff, 0x2aa6e0], red: [0xff756c, 0xffc46a, 0xff3d4e],
  gold: [0xffd36e, 0xfff2c4, 0xff9b4a], violet: [0xb18cff, 0xff8be0, 0x7fe6ff],
  white: [0xffffff, 0xd6fbff, 0xfff4d6],
};
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function addFx(dur, update, end) { const f = { t: 0, dur, update, end }; fx.push(f); return f; }
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.t += dt; f.update(dt, f);
    if (f.t >= f.dur) { f.end && f.end(); const idx = fx.indexOf(f); if (idx >= 0) fx.splice(idx, 1); }
  }
  for (let i = echoes.length - 1; i >= 0; i--) {
    const e = echoes[i]; e.life -= dt;
    if (e.life <= 0) { scene.remove(e.obj); e.mat.dispose(); echoes.splice(i, 1); continue; }
    e.mat.opacity = .34 * (e.life / e.max) * (e.flicker || 1);
  }
}
function spriteBurst(o) {
  const life = o.life || .4, mat = new THREE.SpriteMaterial({ map: o.map || T.glow, color: o.color !== undefined ? o.color : 0xffffff, transparent: true, opacity: o.opacity !== undefined ? o.opacity : 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, rotation: o.rotation || 0 });
  const spr = new THREE.Sprite(mat); spr.position.set(o.x, o.y, o.z); spr.scale.setScalar(o.size || .8); spr.renderOrder = o.renderOrder || 27; scene.add(spr);
  const s0 = o.size || .8, s1 = o.endSize !== undefined ? o.endSize : s0 * 2.2, rot = o.rotation || 0, spin = o.spin || 0;
  addFx(life, (dt, f) => { const k = clamp(f.t / life, 0, 1), e = 1 - Math.pow(1 - k, 2.4); spr.scale.setScalar(lerp(s0, s1, e)); mat.opacity = (o.opacity !== undefined ? o.opacity : 1) * Math.pow(1 - k, 1.5); mat.rotation = rot + spin * f.t; }, () => { scene.remove(spr); mat.dispose(); });
  return spr;
}
function groundRing(x, z, color, start, end, life = .45, opacity = .85) {
  const mat = new THREE.MeshBasicMaterial({ map: T.ring, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, .11, z); m.scale.setScalar(start); m.renderOrder = 6; scene.add(m);
  addFx(life, (dt, f) => { const k = clamp(f.t / life, 0, 1), e = 1 - Math.pow(1 - k, 2.5); m.scale.setScalar(lerp(start, end, e)); mat.opacity = opacity * Math.pow(1 - k, 1.2); }, () => { scene.remove(m); mat.dispose(); });
}
function groundRune(x, z, color, size, life = 1, opts = {}) {
  const baseOpacity = opts.opacity !== undefined ? opts.opacity : .9;
  const mat = new THREE.MeshBasicMaterial({ map: T.rune, color, transparent: true, opacity: baseOpacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, .1 + (opts.lift || 0), z); m.scale.setScalar(size); m.renderOrder = 5; scene.add(m);
  const spin = opts.spin !== undefined ? opts.spin : .7, grow = opts.grow || 1.08;
  addFx(life, (dt, f) => {
    const k = clamp(f.t / life, 0, 1); m.rotation.z -= spin * dt;
    const s = size * (opts.pop ? lerp(.55, grow, clamp(f.t / (opts.pop * life), 0, 1)) : 1); m.scale.setScalar(s);
    mat.opacity = baseOpacity * (opts.fadeIn ? Math.min(1, f.t / (opts.fadeIn * life)) : 1) * (1 - Math.pow(k, 4));
  }, () => { scene.remove(m); mat.dispose(); });
  return { mesh: m, mat };
}
function verticalBeam(x, z, color, radius, height, life = .4, opacity = .8) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.62, 1, 1, 24, 1, true), mat); m.position.set(x, height * .5, z); m.scale.set(radius, height, radius); m.renderOrder = 24; scene.add(m);
  addFx(life, (dt, f) => { const k = clamp(f.t / life, 0, 1); mat.opacity = opacity * Math.sin(Math.PI * Math.min(1, k * 1.2)) * (1 - k * .4); m.scale.x = m.scale.z = radius * (1 + k * .9); }, () => { scene.remove(m); mat.dispose(); });
}
function afterimage(color = 0xa9d7ff, px = player.x, pz = player.z, pfacing = player.facing) {
  const src = heroVisual.visual, obj = src.clone(true), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  obj.traverse(n => { if (n.isSprite) n.visible = false; if (n.isMesh) { n.material = mat; n.castShadow = false; n.receiveShadow = false; } });
  obj.position.set(px, 0, pz); obj.rotation.y = pfacing;
  scene.add(obj); echoes.push({ obj, mat, life: .36, max: .36 });
}
function hitSparks(x, y, z, colorList, n = 4, big = false) {
  starPool.burst(x, y, z, colorList, n, { speed: big ? 4.8 : 2.7, life: big ? .62 : .42, size: big ? .46 : .3, gravity: -3.4, up: big ? 2.5 : 1.5 });
  glowPool.burst(x, y, z, colorList, Math.ceil(n * .7), { speed: big ? 3 : 1.8, life: big ? .42 : .32, size: big ? .8 : .5, gravity: -.5, up: .8, endSize: 0 });
}

/* ───────────── rewards / progression ───────────── */
function addGold(n) { player.gold += n; }
function addXp(n) {
  player.xp += n;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext; player.level++; player.xpNext = 90 + (player.level - 1) * 70;
    player.maxHp += 24; player.hp = Math.min(player.maxHp, player.hp + 38); player.atk += 3;
    groundRing(player.x, player.z, 0x62f3ff, 1.5, 5.5, .65, .9);
    groundRing(player.x, player.z, 0xffd36e, 1.0, 4.2, .8, .8);
    glowPool.burst(player.x, 1.2, player.z, [0x62f3ff, 0xffd36e, 0xffffff], 22, { speed: 3.6, life: .9, size: .6, gravity: -1, up: 2.8 });
    floatText(player.x, 3.2, player.z, 'LEVEL UP', 'heal');
    announce('LEVEL UP', `Lyra reaches level ${player.level} — might and vitality rise`, 'gold', 1800);
  }
}
function addRewards(gold, xp) { addGold(gold); addXp(xp); }

/* ───────────── damage + death ───────────── */
function topY(target) {
  if (target === player) return 3.0;
  if (target.kind === 'minion') return 1.9;
  if (target.kind === 'champ') return 3.3;
  if (target.kind === 'tower') return 5.2;
  return 7.6;
}
function midY(target) {
  if (target === player) return 1.2;
  if (target.kind === 'minion') return 1.0;
  if (target.kind === 'champ') return 1.5;
  if (target.kind === 'tower') return 3.6;
  return 4.4;
}
function damageEntity(target, amount, source, opts = {}) {
  if (!target || !target.alive) return false;
  const sourceTeam = opts.team || source?.team || 'blue';
  if (target.team === sourceTeam) return false;
  if (target === player && player.invuln > 0) return false;
  if (target.kind === 'core' && isWarded(target.team)) {
    if ((source === player || opts.fromPlayer) && state.elapsed - state.coreShieldNotice > 2.2) {
      state.coreShieldNotice = state.elapsed;
      toast(target.team === 'red' ? 'CORE WARDED — shatter its three towers first' : 'YOUR CORE IS WARDED — defend your towers!', 1700);
      groundRing(target.x, target.z, TEAM_COLOR[target.team], 4.5, 7, .5, .6);
      starPool.burst(target.x, 4.4, target.z, HIT_COL[target.team], 9, { speed: 4, life: .5, size: .4 });
    }
    return false;
  }
  let dmg = Math.max(1, Math.round(amount));
  if (sourceTeam === 'blue' && target.team === 'red' && target.kind === 'core' && target.hp - dmg <= 0) dmg = target.hp;
  target.hp = Math.max(0, target.hp - dmg);
  target.hitFlash = .16;
  if (target.model) { target.model.bar.set(target.hp / target.maxHp); target.model.bar.flash(); }

  const fromPlayerSide = sourceTeam === 'blue';
  const my = midY(target);
  if (target === player) {
    addShake(clamp(.16 + dmg * .011, .16, .62)); showHurt(clamp(.32 + dmg * .014, .32, .75));
    floatText(player.x, 3.1, player.z, `-${dmg}`, 'red');
    hitSparks(player.x, 1.3, player.z, HIT_COL.red, 3);
  } else if (!opts.quiet) {
    const cols = target.team === 'red' ? HIT_COL.red : HIT_COL.blue;
    hitSparks(target.x, my, target.z, opts.colors || cols, opts.big ? 6 : 3, !!opts.big);
    if ((source === player || opts.fromPlayer) && opts.float !== false) {
      const cls = opts.floatCls !== undefined ? opts.floatCls : (target.kind === 'core' || target.kind === 'tower' ? 'gold' : '');
      floatText(target.x + (Math.random() - .5) * .5, topY(target) + .1, target.z, `-${dmg}`, cls);
    }
  }
  if (target.hp <= 0) {
    if (target === player) playerDown();
    else killEntity(target, source, opts);
  }
  return true;
}

function playerDown() {
  if (!player.alive) return;
  player.alive = false; player.hp = 0; player.respawnTimer = 6; player.dash = null; player.invuln = 0;
  player.attackAnim = 0; player.castAnim = 0; heroVisual.root.visible = false; reticle.visible = false;
  state.kills.red++; addShake(.9); showHurt(1);
  burstAt(player.x, 1.2, player.z, [0x62f3ff, 0xffffff, 0xffb0a8], 30, 5.2);
  groundRing(player.x, player.z, 0xff756c, 1, 6, .6, .8);
  announce('YOU HAVE FALLEN', 'The Rift will return you in 6 seconds', 'red', 2300);
}
function respawnPlayer() {
  player.alive = true; player.hp = player.maxHp; player.x = 0; player.z = 18.2; player.facing = Math.PI;
  player.invuln = 1.8; player.respawnTimer = 0; player.dash = null;
  for (const k of ['q', 'e', 'r', 'f']) player.cd[k] = 0;
  heroVisual.root.visible = true; player.model.bar.set(1);
  heroVisual.root.position.set(player.x, 0, player.z);
  groundRing(player.x, player.z, 0x62f3ff, 1, 6, .75, .95);
  groundRune(player.x, player.z, 0x62f3ff, 5, .9, { pop: .25, opacity: .8 });
  glowPool.burst(player.x, 1.2, player.z, HIT_COL.blue, 26, { speed: 3.2, life: .9, size: .6, gravity: -.6, up: 3.2 });
  verticalBeam(player.x, player.z, 0x62f3ff, 1.5, 10, .6, .55);
  announce('BACK IN THE FIGHT', 'Your blade hums with renewed rift energy', '', 1500);
}
function burstAt(x, y, z, colors, n = 16, speed = 4) {
  glowPool.burst(x, y, z, colors, n, { speed, life: .8, size: .55, endSize: 0, gravity: -3.2, up: 2.6, drag: 2.4 });
  starPool.burst(x, y, z, colors, Math.ceil(n * .45), { speed: speed * .9, life: .7, size: .5, endSize: 0, gravity: -2.6, up: 2.2, drag: 2.2 });
}
function killEntity(target, source, opts = {}) {
  if (!target.alive) return;
  const sourceTeam = opts.team || source?.team || 'blue';
  const byBlue = sourceTeam === 'blue';
  target.alive = false; target.hp = 0; target.hitFlash = 0;
  if (target.model) { target.model.bar.set(0); target.model.bar.flash(); target.model.root.visible = false; }
  if (target.kind === 'minion') {
    const cols = target.team === 'red' ? HIT_COL.red : HIT_COL.blue;
    burstAt(target.x, 1.0, target.z, cols, 11, 3.4);
    groundRing(target.x, target.z, TEAM_COLOR[target.team], .5, 2.6, .32, .7);
    if (target.team === 'red' && byBlue) addRewards(10, 15);
  } else if (target.kind === 'champ') {
    const c = target;
    c.respawnTimer = c.def.respawn; c.stun = 0; c.pathIndex = 1; c.charge = 0;
    burstAt(c.x, 1.4, c.z, [0xff756c, 0xffd36e, 0xffffff, 0xb18cff], 30, 5.5);
    groundRing(c.x, c.z, 0xff756c, 1, 7.5, .6, .9);
    verticalBeam(c.x, c.z, 0xffb46b, 1.3, 9, .5, .7);
    addShake(.5);
    if (target.team === 'red') {
      state.kills.blue++; player.kills++;
      if (byBlue) addRewards(c.def.gold, c.def.xp);
      announce('CHAMPION SLAIN', `${c.def.name} falls — +${c.def.gold}g`, 'gold', 1700);
    }
  } else if (target.kind === 'tower') {
    const cols = target.team === 'red' ? [0xff756c, 0xffc46a, 0xffffff] : [0x62f3ff, 0xffffff, 0x4b9cff];
    burstAt(target.x, 3.4, target.z, cols, 42, 7.2);
    groundRing(target.x, target.z, TEAM_COLOR[target.team], 1, 12, .75, .95);
    groundRing(target.x, target.z, 0xffffff, .5, 7, .5, .7);
    verticalBeam(target.x, target.z, 0xffffff, 1.9, 14, .55, .65);
    addShake(.75);
    if (target.team === 'red' && byBlue) addRewards(70, 85);
    const left = towers.filter(t => t.team === target.team && t.alive).length;
    if (left === 0) shatterWard(target.team);
    else announce(
      target.team === 'red' ? 'CRIMSON TOWER DESTROYED' : 'AZURE TOWER LOST',
      `${target.lane.toUpperCase()} LANE · ${left} tower${left > 1 ? 's' : ''} remaining`,
      target.team === 'red' ? 'gold' : 'red', 2000
    );
  } else if (target.kind === 'core') {
    const winner = target.team === 'red' ? 'victory' : 'defeat';
    const cols = target.team === 'red' ? [0xff756c, 0xffd36e, 0xffffff, 0x62f3ff] : [0x62f3ff, 0xffffff, 0xff8f84, 0xffd36e];
    burstAt(target.x, 4.2, target.z, cols, 90, 11);
    groundRing(target.x, target.z, TEAM_COLOR[target.team], 1.5, 22, 1.0, 1);
    groundRing(target.x, target.z, 0xffffff, 1, 13, .8, .9);
    groundRing(target.x, target.z, 0xffd36e, .5, 9, 1.1, .8);
    verticalBeam(target.x, target.z, target.team === 'red' ? 0xffb46b : 0x62f3ff, 3, 24, 1.0, .8);
    addShake(1.1); showHurt(.5);
    if (target.light) { target.light.intensity = 150; addFx(1.2, (dt, f) => { target.light.intensity = lerp(150, 8, clamp(f.t / 1.2, 0, 1)); }); }
    state.endSub = target.team === 'red' ? 'The Crimson Core shatters — the Rift is yours' : 'The Azure Core falls — the Crimson tide sweeps the Rift';
    state.endCrest = winner === 'victory' ? '★' : '✹';
    endGame(winner);
  }
}
function shatterWard(team) {
  const core = cores.find(c => c.team === team); if (!core) return;
  const cols = TEAM_COLOR[team] ? HIT_COL[team] : HIT_COL.white;
  groundRing(core.x, core.z, TEAM_COLOR[team], 2, 13, .85, .95);
  groundRing(core.x, core.z, 0xffffff, 1, 9, .65, .85);
  burstAt(core.x, 4.2, core.z, [...cols, 0xffffff], 42, 7.8);
  burstAt(core.x, 4.2, core.z, HIT_COL.violet, 20, 5);
  verticalBeam(core.x, core.z, TEAM_COLOR[team], 2.4, 16, .7, .75);
  addShake(.7);
  if (team === 'red') announce('CRIMSON CORE EXPOSED', 'All towers shattered — destroy the Core!', 'gold', 2500);
  else announce('AZURE CORE EXPOSED', 'Your last tower has fallen — defend the Core!', 'red', 2500);
  toast(team === 'red' ? 'Enemy Core vulnerable — push now!' : 'Your Core is exposed — fall back!', 2300);
}

/* ───────────── health bars tick + dead cleanup ───────────── */
function tickBars(dt) {
  for (const e of [...towers, ...cores, ...champs, ...minions]) if (e.model && e.model.root.visible) e.model.bar.tick(dt);
  heroVisual.bar.tick(dt);
  for (let i = minions.length - 1; i >= 0; i--) {
    if (!minions[i].alive) {
      const m = minions[i]; if (m.model) { scene.remove(m.model.root); m.model.bar.tex.dispose(); m.model.bar.mat.dispose(); }
      minions.splice(i, 1);
    }
  }
}

/* ───────────── basic attack + abilities ───────────── */
function canAct() { return player.alive && !player.dash && player.stun <= 0 && !state.gameOver; }
function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * clamp(t, 0, 1);
}
function facingDir() { return { x: Math.sin(player.facing), z: Math.cos(player.facing) }; }

function tryBasicAttack() {
  if (!canAct() || player.attackCd > 0) return;
  let dx, dz;
  if (input.mouse.active && input.hasAim) {
    dx = input.aim.x - player.x; dz = input.aim.z - player.z;
  } else {
    const t = nearestEnemy('blue', player.x, player.z, 5.6, e => !(e.kind === 'core' && isWarded('red')));
    if (t) { dx = t.x - player.x; dz = t.z - player.z; }
    else { const f = facingDir(); dx = f.x; dz = f.z; }
  }
  let len = Math.hypot(dx, dz);
  if (len < .05) { const f = facingDir(); dx = f.x; dz = f.z; len = 1; }
  dx /= len; dz /= len;
  player.facing = Math.atan2(dx, dz);
  player.attackCd = .4; player.attackAnim = 1; player.castAnim = 0;
  player.attackLunge = 1;
  const rot = Math.atan2(-dz, dx);
  const fx0 = player.x + dx * 1.7, fz0 = player.z + dz * 1.7;
  spriteBurst({ x: fx0, y: 1.05, z: fz0, map: T.slash, color: 0x8ffaff, size: 2.1, endSize: 4.2, life: .24, opacity: 1, rotation: rot, spin: -.7 });
  spriteBurst({ x: player.x + dx * 1.2, y: .95, z: player.z + dz * 1.2, map: T.slash, color: 0xf2ffff, size: 1.35, endSize: 2.6, life: .18, opacity: .9, rotation: rot, spin: -.5 });
  glowPool.spawn({ x: fx0, y: 1.0, z: fz0, vx: dx * 3, vz: dz * 3, vy: .4, life: .28, size: 1.4, endSize: .2, color: 0x7ff6ff, opacity: .55, drag: 3 });
  // Cone damage.
  const targetList = aliveOf.red;
  for (const t of targetList) {
    if (!t.alive) continue;
    const tx = t.x - player.x, tz = t.z - player.z, d = Math.hypot(tx, tz) || .001;
    const reach = 3.95 + (t.r || .5) * .55;
    if (d > reach) continue;
    const dot = (tx / d) * dx + (tz / d) * dz;
    if (dot < 0.53) continue;
    const dealt = damageEntity(t, player.atk + player.level * 0, player, { fromPlayer: true });
    if (dealt) starPool.burst(t.x, midY(t), t.z, HIT_COL.blue, 3, { speed: 3.6, life: .35, size: .36, gravity: -3, up: 1.6 });
  }
  addShake(.07);
}

function getDashTarget() {
  let dx, dz, len;
  if (input.mouse.active && input.hasAim) {
    dx = input.aim.x - player.x; dz = input.aim.z - player.z; const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d; len = 7.2;
  } else {
    const t = nearestEnemy('blue', player.x, player.z, 9.0, e => !(e.kind === 'core' && isWarded('red')));
    if (t) {
      dx = t.x - player.x; dz = t.z - player.z; const d = Math.hypot(dx, dz) || 1;
      dx /= d; dz /= d; len = clamp(d + 1.3, 4.0, 7.2);
    } else { const f = facingDir(); dx = f.x; dz = f.z; len = 7.2; }
  }
  return { dx, dz, len, x: clamp(player.x + dx * len, -27, 27), z: clamp(player.z + dz * len, -27, 27) };
}
function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const t = clamp((wx * vx + wz * vz) / (vx * vx + vz * vz || 1), 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function castAbility(ab) {
  if (!canAct() || state.gameOver) return;
  if (player.cd[ab] > 0) return;
  if (ab === 'q') {
    const aim = abilityAim(14.0);
    let dx = aim.x - player.x, dz = aim.z - player.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    player.facing = Math.atan2(dx, dz); player.castAnim = 1; player.attackAnim = 0;
    player.cd.q = player.maxCd.q; player.attackCd = Math.max(player.attackCd, .12);
    spawnCrescent(dx, dz);
    addShake(.1);
  } else if (ab === 'e') {
    const dst = getDashTarget();
    player.facing = Math.atan2(dst.dx, dst.dz);
    player.cd.e = player.maxCd.e; player.castAnim = 0; player.attackAnim = 0;
    const sx = player.x, sz = player.z;
    player.dash = { sx, sz, ex: dst.x, ez: dst.z, t: 0, dur: .16 };
    player.invuln = Math.max(player.invuln, .36);
    // Slash through everything along the phase line.
    for (const t of [...aliveOf.red]) {
      if (!t.alive) continue;
      if (t.kind === 'core' && isWarded('red')) continue;
      if (segDist(t.x, t.z, sx, sz, dst.x, dst.z) <= 1.45 + (t.r || .5) * .4) {
        damageEntity(t, 32 + player.level * 4, player, { fromPlayer: true });
        starPool.burst(t.x, midY(t), t.z, HIT_COL.violet, 6, { speed: 4, life: .45, size: .42, gravity: -2.5, up: 1.8 });
      }
    }
    // Afterimages + rift rupture at destination.
    for (let k = 0; k < 4; k++) {
      const px = lerp(sx, dst.x, k / 4), pz = lerp(sz, dst.z, k / 4);
      after(k * .035, () => afterimage(k % 2 ? 0xb18cff : 0x8ff4ff, px, pz, player.facing));
    }
    afterimage(0xa9d7ff, sx, sz, player.facing);
    afterimage(0xb18cff, (sx + dst.x) / 2, (sz + dst.z) / 2, player.facing);
    groundRune(dst.x, dst.z, 0xb18cff, 5.6, .62, { pop: .3, opacity: .78, spin: 1.4 });
    addFx(.3, () => {}, () => {
      if (state.gameOver) return;
      burstAt(dst.x, 1.0, dst.z, HIT_COL.violet, 22, 5.4);
      groundRing(dst.x, dst.z, 0xb18cff, 1.2, 6.6, .48, .95);
      groundRing(dst.x, dst.z, 0x8ff4ff, .7, 4.4, .36, .75);
      verticalBeam(dst.x, dst.z, 0xc38cff, 1.2, 8, .38, .5);
      for (const t of [...aliveOf.red]) {
        if (!t.alive) continue;
        if (t.kind === 'core' && isWarded('red')) continue;
        if (Math.hypot(t.x - dst.x, t.z - dst.z) <= 3.05 + (t.r || .5) * .35) {
          damageEntity(t, 26 + player.level * 3, player, { fromPlayer: true });
        }
      }
      addShake(.3);
    });
  } else if (ab === 'r') {
    const aim = abilityAim(11.0);
    player.facing = Math.atan2(aim.x - player.x, aim.z - player.z);
    player.castAnim = 1; player.attackAnim = 0; player.cd.r = player.maxCd.r;
    spawnEventHorizon(aim.x, aim.z);
  } else if (ab === 'f') {
    const aim = abilityAim(12.5);
    player.facing = Math.atan2(aim.x - player.x, aim.z - player.z);
    player.castAnim = 1; player.attackAnim = 0; player.cd.f = player.maxCd.f;
    spawnStarfall(aim.x, aim.z);
  }
}
function after(delay, fn) { addFx(Math.max(.0001, delay), () => {}, fn); }

/* ───────────── projectiles: player wave, orbs, bolts ───────────── */
const orbGeo = new THREE.SphereGeometry(1, 8, 6);
const orbColors = {
  blue: { main: 0x62f3ff, bright: 0xeaffff }, red: { main: 0xff6b5e, bright: 0xfff0d0 },
  gold: { main: 0xffd36e, bright: 0xfff6d8 }, violet: { main: 0xd082ff, bright: 0xffe9ff },
};
function spawnOrb(o) {
  const col = orbColors[o.colorKey || (o.team === 'blue' ? 'blue' : 'red')];
  const sx = o.x, sz = o.z, sy = o.y !== undefined ? o.y : 1.2, ty = o.targetY !== undefined ? o.targetY : 1.15;
  const dx = o.targetX - sx, dz = o.targetZ - sz, dist = Math.hypot(dx, dz) || 1;
  const speed = o.speed || 12;
  const vx = dx / dist * speed, vz = dz / dist * speed, vy = (ty - sy) / Math.max(dist, 1) * speed * .75;
  const group = new THREE.Group(); group.position.set(sx, sy, sz);
  const coreMat = new THREE.MeshBasicMaterial({ color: col.bright }); const core = new THREE.Mesh(orbGeo, coreMat); core.scale.setScalar(o.size || .2); group.add(core);
  const glowMat = new THREE.SpriteMaterial({ map: T.glow, color: col.main, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Sprite(glowMat); glow.scale.setScalar((o.size || .2) * 6.2); group.add(glow);
  scene.add(group);
  projectiles.push({
    kind: 'orb', x: sx, y: sy, z: sz, vx, vy, vz, life: (o.range || 22) / speed, damage: o.damage, team: o.team, source: o.source,
    radius: o.radius || .44, group, glowMat, coreMat, fromPlayer: !!o.fromPlayer, colorKey: o.colorKey, trailColor: col.main, trailT: 0,
  });
}
function spawnCrescent(dx, dz) {
  const ang = Math.atan2(-dz, dx), g = new THREE.Group();
  const m1 = new THREE.SpriteMaterial({ map: T.crescent, color: 0x39dcff, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, rotation: ang });
  const s1 = new THREE.Sprite(m1); s1.scale.set(3.8, 3.15, 1); g.add(s1);
  const m2 = new THREE.SpriteMaterial({ map: T.crescent, color: 0xeaffff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, rotation: ang });
  const s2 = new THREE.Sprite(m2); s2.scale.set(2.8, 2.3, 1); s2.position.z = .01; g.add(s2);
  const m3 = new THREE.SpriteMaterial({ map: T.glow, color: 0x45e9ff, transparent: true, opacity: .48, blending: THREE.AdditiveBlending, depthWrite: false });
  const s3 = new THREE.Sprite(m3); s3.scale.set(5.4, 4.6, 1); s3.position.z = -.02; g.add(s3);
  const x = player.x + dx * 1.15, z = player.z + dz * 1.15, y = 1.05; g.position.set(x, y, z); scene.add(g);
  projectiles.push({ kind: 'crescent', x, z, y, vx: dx * 18, vz: dz * 18, dy: dz, dx, life: 14.2 / 18, damage: 42 + player.level * 6, team: 'blue', source: player, radius: 1.35, group: g, mats: [m1, m2, m3], hitSet: new Set(), fromPlayer: true, trailT: 0 });
  for (let i = 0; i < 12; i++) starPool.spawn({ x, y: y + (Math.random() - .5) * 1.2, z, vx: dx * (2 + Math.random() * 5) + (Math.random() - .5) * 3, vz: dz * (2 + Math.random() * 5) + (Math.random() - .5) * 3, vy: (Math.random() - .4) * 2.4, life: .3 + Math.random() * .25, size: .35 + Math.random() * .3, endSize: 0, color: pick(HIT_COL.blue), gravity: -.5, drag: 2.2, opacity: 1 });
}
function destroyProjectile(p) {
  scene.remove(p.group);
  if (p.kind === 'crescent') { for (const m of p.mats) m.dispose(); }
  else { p.glowMat.dispose(); p.coreMat.dispose(); }
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.life -= dt;
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (p.kind === 'orb') p.y += p.vy * dt;
    p.group.position.set(p.x, p.kind === 'crescent' ? p.y + Math.sin(state.elapsed * 20) * .05 : p.y, p.z);
    if (p.kind === 'crescent') p.group.scale.setScalar(1 + Math.sin(state.elapsed * 26) * .05);
    // trails
    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = p.kind === 'crescent' ? .022 : .04;
      const cols = p.kind === 'crescent' ? HIT_COL.blue : (p.colorKey === 'gold' ? HIT_COL.gold : p.team === 'blue' ? HIT_COL.blue : HIT_COL.red);
      glowPool.spawn({
        x: p.x - (p.dx || 0) * (p.kind === 'crescent' ? .5 : 0) + (Math.random() - .5) * .25, y: p.y - .25 + (Math.random() - .5) * .4, z: p.z + (Math.random() - .5) * .25,
        vx: (Math.random() - .5) * .6, vy: (Math.random() - .2) * .5, vz: (Math.random() - .5) * .6, life: p.kind === 'crescent' ? .35 : .28,
        size: p.kind === 'crescent' ? 1.1 : .62, endSize: 0, color: pick(cols), opacity: p.kind === 'crescent' ? .75 : .8, drag: 2.5,
      });
    }
    let hit = false;
    if (p.kind === 'crescent') {
      for (const t of aliveOf.red) {
        if (!t.alive || p.hitSet.has(t)) continue;
        if (t.kind === 'core' && isWarded('red')) continue;
        const reach = p.radius + (t.r || .5) * .6;
        if (Math.hypot(t.x - p.x, t.z - p.z) <= reach) {
          p.hitSet.add(t);
          damageEntity(t, p.damage, player, { fromPlayer: true, big: true });
          hitSparks(t.x, midY(t), t.z, HIT_COL.blue, 8, true);
          spriteBurst({ x: t.x, y: midY(t), z: t.z, map: T.star, color: 0xbefcff, size: .8, endSize: 3.4, life: .32, opacity: .95, spin: 3 });
        }
      }
    } else {
      const foes = p.team === 'blue' ? aliveOf.red : aliveOf.blue;
      for (const t of foes) {
        if (!t.alive) continue;
        if (t.kind === 'core' && isWarded(t.team)) continue;
        const reach = p.radius + (t.r || .5) * (t === player ? .55 : .6);
        if (Math.hypot(t.x - p.x, t.z - p.z) <= reach) {
          const dealt = damageEntity(t, p.damage, p.source, { team: p.team, fromPlayer: p.fromPlayer && p.team === 'blue' });
          hitSparks(t.x, t === player ? 1.35 : midY(t), t.z, p.team === 'blue' ? HIT_COL.blue : HIT_COL.red, 5);
          spriteBurst({ x: t.x, y: t === player ? 1.4 : midY(t), z: t.z, map: T.glow, color: p.team === 'blue' ? 0x8ff8ff : 0xffa080, size: .7, endSize: 2.5, life: .26, opacity: .9 });
          if (dealt || t === player) { hit = true; break; }
        }
      }
    }
    if (hit || p.life <= 0 || Math.abs(p.x) > 32 || Math.abs(p.z) > 32) {
      if (p.kind === 'crescent') {
        burstAt(p.x, 1.0, p.z, HIT_COL.blue, 8, 3);
      }
      destroyProjectile(p); projectiles.splice(i, 1);
    }
  }
}

/* ───────────── Event Horizon (R) ───────────── */
function spawnEventHorizon(x, z) {
  const R = 4.35, DUR = 2.55, SRC = 0xff7bd9, CY = 0x8f7bff;
  const group = new THREE.Group(); group.position.set(x, 0, z); scene.add(group);
  const mkPlane = (map, color, opacity, size, y, rotZ = 0) => {
    const mat = new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = rotZ; m.scale.setScalar(size); m.position.y = y; m.renderOrder = 7; group.add(m); return { m, mat };
  };
  const v1 = mkPlane(T.vortex, SRC, .9, R * 2.35, .15, 0);
  const v2 = mkPlane(T.vortex, CY, .65, R * 1.65, .19, 1.3);
  const rune = mkPlane(T.rune, 0xffc7ef, .55, R * 2.2, .12, 0);
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x12061e, transparent: true, opacity: .88 });
  const dark = new THREE.Mesh(new THREE.SphereGeometry(.62, 18, 12), darkMat); dark.position.y = .85; group.add(dark);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffb3ef, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(new THREE.SphereGeometry(.32, 14, 10), coreMat); core.position.y = .85; group.add(core);
  const glowMat = new THREE.SpriteMaterial({ map: T.glow, color: SRC, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Sprite(glowMat); glow.scale.set(4.4, 4.4, 1); glow.position.y = 1.0; group.add(glow);
  const ring = (radius, tube, color) => {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 40), mat); m.position.y = 1.15; group.add(m); return { m, mat };
  };
  const r1 = ring(1.5, .07, SRC), r2 = ring(1.05, .055, 0x9ff8ff);
  r2.m.rotation.x = 1.0; r2.m.rotation.z = .4;
  const pyrMat = new THREE.MeshBasicMaterial({ color: 0xd887ff, transparent: true, opacity: .24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const pyr = new THREE.Mesh(new THREE.CylinderGeometry(.9, R * .8, 7.5, 28, 1, true), pyrMat); pyr.position.y = 3.9; group.add(pyr);
  const light = new THREE.PointLight(0xd56cff, 26, 11, 2); light.position.set(0, 2, 0); group.add(light);
  burstAt(x, 1.0, z, [SRC, CY, 0xffffff], 22, 4.8);
  groundRing(x, z, SRC, 1.2, R * 2.3, .5, .9);
  addShake(.25);

  zones.push({
    type: 'gravity', x, z, radius: R, t: 0, dur: DUR, tickTimer: .2, source: player, group, light,
    visual: { v1, v2, rune, dark, core, glow, glowMat, r1, r2, coreMat, darkMat, pyr, pyrMat, light },
  });
}

function updateZones(dt) {
  for (let i = zones.length - 1; i >= 0; i--) {
    const zone = zones[i]; zone.t += dt;
    const k = clamp(zone.t / zone.dur, 0, 1);
    if (zone.type === 'gravity') {
      const v = zone.visual, t = state.elapsed;
      // grow-in / collapse-out
      let scale = 1; let fade = 1;
      if (zone.t < .22) { const a = zone.t / .22; scale = .55 + .45 * (1 - Math.pow(1 - a, 2)); fade = a; }
      if (k > .86) { const a = (k - .86) / .14; scale *= 1 - a * .55; fade = 1 - a; }
      zone.group.scale.set(scale, 1, scale);
      v.v1.m.rotation.z -= dt * (2.2 + k * 2.6); v.v2.m.rotation.z += dt * (3.6 + k * 2.0); v.rune.m.rotation.z += dt * .9;
      v.r1.m.rotation.x = t * 1.3; v.r1.m.rotation.y = t * .8; v.r2.m.rotation.x = -t * 1.7; v.r2.m.rotation.y = -t * 1.1;
      const pulse = .5 + .5 * Math.sin(t * 9);
      v.dark.scale.setScalar(.8 + pulse * .12 + k * .4); v.core.scale.setScalar(.9 + pulse * .2); v.coreMat.opacity = (.55 + pulse * .4) * fade;
      v.glowMat.opacity = (.45 + pulse * .2 + k * .2) * fade; v.glow.scale.setScalar(3.8 + pulse * .7 + k * 1.4);
      v.v1.mat.opacity = .85 * fade; v.v2.mat.opacity = .6 * fade; v.rune.mat.opacity = .5 * fade;
      v.pyrMat.opacity = (.14 + pulse * .08 + k * .1) * fade; v.light.intensity = (22 + pulse * 10) * fade;
      v.r1.mat.opacity = .85 * fade; v.r2.mat.opacity = .8 * fade;
      // Swirling motes drawn inward.
      for (let s = 0; s < 3; s++) {
        const a = Math.random() * TAU, r = zone.radius * (.55 + Math.random() * .62), px = zone.x + Math.cos(a) * r, pz = zone.z + Math.sin(a) * r;
        glowPool.spawn({ x: px, y: .25 + Math.random() * 2.2, z: pz, vx: -Math.cos(a) * 3.0 - Math.sin(a) * 2.2, vy: .5 + Math.random(), vz: -Math.sin(a) * 3.0 + Math.cos(a) * 2.2, life: .55 + Math.random() * .25, size: .36 + Math.random() * .3, endSize: .05, color: pick([SRC, CY, 0x9ff8ff, 0xffffff]), gravity: 0, drag: .6, opacity: .85 });
      }
      // Gravity pull on enemy units.
      for (const c of [...champs, ...minions]) {
        if (!c.alive || c.team !== 'red') continue;
        const dx = zone.x - c.x, dz = zone.z - c.z, d = Math.hypot(dx, dz);
        if (d > zone.radius * 1.72 || d < .55) continue;
        const pull = (c.kind === 'champ' ? 2.25 : 3.1) * (0.5 + k * .8) * lerp(1, .45, clamp(d / (zone.radius * 1.72), 0, 1));
        c.x = clamp(c.x + dx / d * pull * dt, -29, 29); c.z = clamp(c.z + dz / d * pull * dt, -29, 29);
        if (Math.random() < .12) starPool.spawn({ x: c.x, y: midY(c), z: c.z, vx: dx / d * 1.5, vz: dz / d * 1.5, vy: .8, life: .35, size: .32, endSize: 0, color: SRC, opacity: .8, gravity: 0, drag: 1 });
      }
      zone.tickTimer -= dt;
      if (zone.tickTimer <= 0 && zone.t < zone.dur - .12) {
        zone.tickTimer = .43;
        const dmg = 11 + player.level * 2;
        for (const tgt of [...aliveOf.red]) {
          if (!tgt.alive) continue;
          const extra = tgt.kind === 'tower' ? .8 : tgt.kind === 'core' ? 1.0 : 0.0;
          if (Math.hypot(tgt.x - zone.x, tgt.z - zone.z) <= zone.radius + extra) {
            damageEntity(tgt, dmg, player, { fromPlayer: true, quiet: false, floatCls: 'info' });
          }
        }
        groundRing(zone.x, zone.z, SRC, zone.radius * 1.05, zone.radius * .55, .34, .5);
        spriteBurst({ x: zone.x, y: 1.0, z: zone.z, map: T.star, color: 0xffc7f4, size: 1.0, endSize: 4.6, life: .34, opacity: .75, spin: 4 });
      }
      if (zone.t >= zone.dur) {
        // Final implosion.
        if (!state.gameOver) {
          const boom = 24 + player.level * 4;
          for (const tgt of [...aliveOf.red]) {
            if (!tgt.alive) continue;
            const extra = tgt.kind === 'tower' ? .6 : tgt.kind === 'core' ? .9 : 0;
            if (Math.hypot(tgt.x - zone.x, tgt.z - zone.z) <= zone.radius + .5 + extra) damageEntity(tgt, boom, player, { fromPlayer: true, big: true });
          }
          burstAt(zone.x, 1.2, zone.z, [SRC, CY, 0xffffff, 0x62f3ff], 40, 7.5);
          groundRing(zone.x, zone.z, SRC, 1.5, 12.5, .6, .95); groundRing(zone.x, zone.z, 0xffffff, 1, 7.5, .45, .85);
          verticalBeam(zone.x, zone.z, 0xd887ff, 2.0, 15, .55, .75);
          spriteBurst({ x: zone.x, y: 1.3, z: zone.z, map: T.glow, color: 0xffb3ef, size: 2, endSize: 15, life: .42, opacity: .9 });
          addShake(.52);
        }
        scene.remove(zone.group);
        disposeGroup(zone.group);
        zones.splice(i, 1);
      }
    }
  }
}
function disposeGroup(group) {
  group.traverse(n => { if (n.material) { if (Array.isArray(n.material)) n.material.forEach(m => m.dispose()); else n.material.dispose(); } });
}

/* ───────────── Starfall (F) ───────────── */
function spawnStarfall(x, z) {
  const R = 4.55, FALL = .56;
  groundRune(x, z, 0xffd36e, R * 2.15, FALL, { pop: .35, spin: 1.5, opacity: .95, grow: 1.04 });
  groundRune(x, z, 0x62f3ff, R * 1.35, FALL, { pop: .35, spin: -2.3, opacity: .8, grow: 1.06 });
  verticalBeam(x, z, 0xffd36e, R * .4, 12, FALL, .22);
  // Falling star.
  const startX = x + 4.5, startY = 24, startZ = z - 4.5, endX = x, endY = 1.1, endZ = z;
  const mMat = new THREE.SpriteMaterial({ map: T.star, color: 0xfff0b8, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
  const meteor = new THREE.Sprite(mMat); meteor.scale.set(2.6, 4.4, 1); meteor.renderOrder = 30; scene.add(meteor);
  let impacted = false, trailT = 0;
  const fxObj = addFx(FALL, (dt, f) => {
    const k = clamp(f.t / FALL, 0, 1), e = k * k;
    const mx = lerp(startX, endX, e), my = lerp(startY, endY, e), mz = lerp(startZ, endZ, e);
    meteor.position.set(mx, my, mz); mMat.rotation = -.6; mMat.opacity = k < .12 ? k / .12 : 1;
    trailT -= dt;
    if (trailT <= 0) {
      trailT = .012;
      for (let j = 0; j < 3; j++) {
        starPool.spawn({ x: mx + (Math.random() - .5) * .9, y: my + (Math.random() - .5) * .9, z: mz + (Math.random() - .5) * .9, vx: (Math.random() - .5) * 2.5, vy: 2 + Math.random() * 3, vz: (Math.random() - .5) * 2.5, life: .45 + Math.random() * .25, size: .5 + Math.random() * .4, endSize: 0, color: pick([0xffd36e, 0xfff0b8, 0x62f3ff]), gravity: 1.5, drag: 1.2, opacity: .95 });
      }
      glowPool.spawn({ x: mx + (Math.random() - .5) * .8, y: my + (Math.random() - .5) * .8, z: mz + (Math.random() - .5) * .8, vx: 0, vy: 2.2, vz: 0, life: .5, size: 1.5, endSize: .2, color: 0xffb85c, opacity: .55, gravity: 0, drag: 1 });
    }
  }, () => {
    scene.remove(meteor); mMat.dispose();
    if (impacted || state.gameOver) return; impacted = true;
    starfallImpact(x, z, R);
  });
}
function starfallImpact(x, z, R) {
  addShake(1.05);
  spriteBurst({ x, y: 1.1, z, map: T.glow, color: 0xffe7a8, size: 4, endSize: 25, life: .6, opacity: 1 });
  spriteBurst({ x, y: 1.2, z, map: T.star, color: 0xbefcff, size: 3.2, endSize: 18, life: .5, opacity: .95, spin: 2.2 });
  spriteBurst({ x, y: 1.5, z, map: T.star, color: 0xfff4d4, size: 2, endSize: 11, life: .36, opacity: .95, spin: -3.4 });
  groundRing(x, z, 0xffd36e, 1, 21, .85, 1); groundRing(x, z, 0x62f3ff, 1, 15, .65, .9); groundRing(x, z, 0xffffff, .8, 9, .45, .85);
  verticalBeam(x, z, 0xffe4a0, 2.9, 24, .7, .95); verticalBeam(x, z, 0x8ff8ff, 1.3, 20, .55, .7);
  burstAt(x, 1.2, z, [...HIT_COL.gold, ...HIT_COL.blue, 0xffffff], 70, 9.5);
  burstAt(x, 1.0, z, HIT_COL.violet, 24, 6.2);
  coreFlash(x, z, 42);
  const dmg = 92 + player.level * 8;
  for (const tgt of [...aliveOf.red]) {
    if (!tgt.alive) continue;
    const reach = R + (tgt.kind === 'tower' ? 1.0 : tgt.kind === 'core' ? 1.3 : (tgt.r || .5) * .3);
    if (Math.hypot(tgt.x - x, tgt.z - z) <= reach) {
      const dealt = damageEntity(tgt, dmg, player, { fromPlayer: true, big: true });
      if (dealt && tgt.kind !== 'core' && tgt.kind !== 'tower') tgt.stun = Math.max(tgt.stun || 0, 1.25);
    }
  }
  // Lingering scorched rune glow.
  groundRune(x, z, 0xffd36e, R * 1.9, 1.1, { opacity: .35, spin: .4, fadeIn: 0, grow: 1.05 });
}
function coreFlash(x, z, size) {
  const p = new THREE.PointLight(0xffd36e, 90, 22, 2); p.position.set(x, 5, z); scene.add(p);
  addFx(.55, (dt, f) => { p.intensity = lerp(90, 0, clamp(f.t / .55, 0, 1)); }, () => scene.remove(p));
}

/* ───────────── player update ───────────── */
function resolveStructures(e) {
  for (const s of [...towers, ...cores]) {
    if (!s.alive) continue;
    const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) || .001, minD = s.r + e.r + .16;
    if (d < minD) { e.x = s.x + dx / d * minD; e.z = s.z + dz / d * minD; }
  }
  e.x = clamp(e.x, -ARENA, ARENA); e.z = clamp(e.z, -ARENA, ARENA);
}
function updatePlayer(dt, time) {
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.attackAnim = Math.max(0, player.attackAnim - dt / .42);
  player.castAnim = Math.max(0, player.castAnim - dt * 4.4);
  player.hitFlash = Math.max(0, player.hitFlash - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.stun = Math.max(0, player.stun - dt);
  for (const k of ['q', 'e', 'r', 'f']) if (player.cd[k] > 0) player.cd[k] = Math.max(0, player.cd[k] - dt);

  if (!player.alive) {
    player.respawnTimer -= dt;
    if (player.respawnTimer <= 0) respawnPlayer();
    return;
  }

  if (player.dash) {
    const d = player.dash; d.t += dt / d.dur; const k = clamp(d.t, 0, 1);
    player.x = lerp(d.sx, d.ex, k); player.z = lerp(d.sz, d.ez, k); player.moving = false;
    for (let j = 0; j < 3; j++) glowPool.spawn({
      x: player.x + (Math.random() - .5) * .9, y: .5 + Math.random() * 1.9, z: player.z + (Math.random() - .5) * .9,
      vx: (d.sx - d.ex) * .6 + (Math.random() - .5) * 1.2, vy: (Math.random() - .3) * 1.2, vz: (d.sz - d.ez) * .6 + (Math.random() - .5) * 1.2,
      life: .38, size: .95, endSize: .08, color: pick(HIT_COL.violet), opacity: .78, drag: 2.5, gravity: 0,
    });
    heroVisual.root.position.set(player.x, 0, player.z); heroVisual.root.rotation.y = player.facing;
    heroVisual.animate(time, dt, { moving: false, attackAnim: 0, castAnim: 0, dash: true, hitFlash: player.hitFlash, stun: 0 });
    if (k >= 1) {
      player.dash = null; groundRing(player.x, player.z, 0xb18cff, 1.0, 4.2, .3, .75);
      resolveStructures(player); heroVisual.root.position.set(player.x, 0, player.z);
    }
    return;
  }

  const mv = currentMove();
  if (player.stun <= 0 && mv.len > .06) {
    const sp = player.speed * mv.len;
    player.x += mv.x * sp * dt; player.z += mv.z * sp * dt; player.moving = true;
  } else player.moving = false;
  resolveStructures(player);

  // Facing: cursor on desktop, nearest threat or movement direction on touch/keyboard.
  let desired = player.facing;
  if (input.mouse.active && input.hasAim) {
    const dx = input.aim.x - player.x, dz = input.aim.z - player.z;
    if (Math.hypot(dx, dz) > .55) desired = Math.atan2(dx, dz);
  } else {
    const near = nearestEnemy('blue', player.x, player.z, 6.8, e => !(e.kind === 'core' && isWarded('red')));
    if (near) desired = Math.atan2(near.x - player.x, near.z - player.z);
    else if (mv.len > .06) desired = Math.atan2(mv.x, mv.z);
  }
  if (player.stun <= 0) player.facing = angleLerp(player.facing, desired, 1 - Math.exp(-dt * 17));

  // Blue core sanctuary mends nearby wounds.
  const blueCore = cores.find(c => c.team === 'blue');
  if (blueCore && blueCore.alive && player.hp < player.maxHp && Math.hypot(player.x - blueCore.x, player.z - blueCore.z) < 7.2) {
    player.hp = Math.min(player.maxHp, player.hp + 16 * dt);
  }
  player.model.bar.set(player.hp / player.maxHp);

  if (player.stun <= 0 && (input.mouse.down || input.touchAttack || input.keys.has('Space')) && player.attackCd <= 0) tryBasicAttack();

  heroVisual.root.position.set(player.x, 0, player.z); heroVisual.root.rotation.y = player.facing;
  heroVisual.animate(time, dt, { moving: player.moving && player.stun <= 0, attackAnim: player.attackAnim, castAnim: player.castAnim, dash: false, hitFlash: player.hitFlash, stun: player.stun });
}

/* ───────────── minion waves + AI ───────────── */
function spawnMinion(team, lane, side = 0) {
  const path = lanes[lane][team], p0 = path[0];
  const model = createMinionModel(stage, team, Math.random() * TAU);
  const m = {
    kind: 'minion', team, lane, x: clamp(p0.x + side * .55 + (Math.random() - .5) * .3, -27, 27), z: p0.z + (Math.random() - .5) * .35,
    r: .55, hp: 58, maxHp: 58, alive: true, speed: 2.8, atk: 7, attackCd: .35 + Math.random() * .35, attackAnim: 0, hitFlash: 0, stun: 0,
    moving: false, facing: team === 'blue' ? Math.PI : 0, path, pathIndex: 1, phase: Math.random() * TAU, model, fallback: null,
  };
  model.root.position.set(m.x, 0, m.z); model.root.rotation.y = m.facing; scene.add(model.root); minions.push(m);
  groundRing(m.x, m.z, TEAM_COLOR[team], .3, 1.5, .35, .5);
}
function spawnWave() {
  state.wave++; state.waveTimer = 12.5;
  for (const team of ['blue', 'red']) {
    let count = minions.reduce((n, m) => n + (m.alive && m.team === team ? 1 : 0), 0);
    for (const def of [['mid', -.5], ['mid', .5], ['west', 0], ['east', 0]]) {
      if (count >= 8) break;
      spawnMinion(team, def[0], def[1]); count++;
    }
  }
}
function updateWaves(dt) {
  state.waveTimer -= dt;
  if (state.waveTimer <= 0) spawnWave();
}
function minionReach(m, target) {
  if (target.kind === 'core') return 4.7;
  if (target.kind === 'tower') return 3.25;
  return 1.95 + (target.r || .5) * .6;
}
function updateMinions(dt, time) {
  for (const m of minions) {
    if (!m.alive) continue;
    m.attackCd -= dt; m.attackAnim = Math.max(0, m.attackAnim - dt / .3); m.hitFlash = Math.max(0, m.hitFlash - dt); m.stun = Math.max(0, m.stun - dt);
    m.moving = false;
    if (m.stun > 0) { syncMinion(m, dt, time); continue; }
    const foes = m.team === 'blue' ? aliveOf.red : aliveOf.blue;
    let target = null, best = 1e9;
    for (const e of foes) {
      if (!e.alive) continue;
      if (e.kind === 'core' && isWarded(e.team)) continue;
      const d = Math.hypot(e.x - m.x, e.z - m.z);
      const aggro = e.kind === 'core' ? 5.8 : e.kind === 'tower' ? 5.7 : 5.0;
      if (d > aggro) continue;
      const score = d + (e.kind === 'tower' ? 2.6 : e.kind === 'core' ? 4.5 : 0) + (e === player ? 2.2 : 0);
      if (score < best) { best = score; target = e; }
    }
    // At lane end, minions seek remaining towers so they keep pressuring.
    if (!target) {
      const last = m.path[m.path.length - 1];
      if (m.pathIndex >= m.path.length - 1 && Math.hypot(last.x - m.x, last.z - m.z) < 2.2) {
        let fb = null, fbd = 1e9;
        for (const e of foes) {
          if (!e.alive || (e.kind !== 'tower' && e.kind !== 'core')) continue;
          if (e.kind === 'core' && isWarded(e.team)) continue;
          const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < fbd) { fbd = d; fb = e; }
        }
        if (fb) target = fb;
      }
    }
    if (target) {
      const dx = target.x - m.x, dz = target.z - m.z, d = Math.hypot(dx, dz) || 1;
      m.facing = angleLerp(m.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
      const reach = minionReach(m, target);
      if (d > reach) { m.x += dx / d * m.speed * dt; m.z += dz / d * m.speed * dt; m.moving = true; }
      else if (m.attackCd <= 0) {
        m.attackCd = .95; m.attackAnim = 1;
        spawnOrb({ x: m.x, z: m.z, y: 1.08, targetX: target.x + (target.kind === 'champ' || target === player ? (Math.random() - .5) * .8 : 0), targetZ: target.z, targetY: target === player ? 1.2 : midY(target), speed: 10.5, damage: m.atk, team: m.team, source: m, colorKey: m.team === 'red' ? 'red' : 'blue', radius: .36, range: 8.5, size: .11 });
      }
    } else {
      const idx = Math.min(m.pathIndex, m.path.length - 1), wp = m.path[idx];
      let dx = wp.x - m.x, dz = wp.z - m.z, d = Math.hypot(dx, dz) || 1;
      if (d < .95 && m.pathIndex < m.path.length - 1) { m.pathIndex++; }
      else if (d > .05) {
        m.x += dx / d * m.speed * dt; m.z += dz / d * m.speed * dt; m.moving = true;
        m.facing = angleLerp(m.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
      }
    }
    m.x = clamp(m.x, -28.6, 28.6); m.z = clamp(m.z, -28.6, 28.6);
    syncMinion(m, dt, time);
  }
  // Soft separation so minions fan out instead of stacking.
  for (let i = 0; i < minions.length; i++) {
    const a = minions[i]; if (!a.alive) continue;
    for (let j = i + 1; j < minions.length; j++) {
      const b = minions[j]; if (!b.alive || b.team !== a.team) continue;
      let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz);
      if (d < .92 && d > .001) { const push = (.92 - d) * .5; dx /= d; dz /= d; a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push; }
    }
  }
}
function syncMinion(m, dt, time) {
  m.model.root.position.set(m.x, 0, m.z); m.model.root.rotation.y = m.facing;
  m.model.animate(time, dt, { attackLunge: m.attackAnim, hitFlash: m.hitFlash, stun: m.stun });
}

/* ───────────── tower + core updates ───────────── */
function updateTowers(dt, time) {
  for (const t of towers) {
    if (!t.alive) continue;
    t.cd -= dt; t.hitFlash = Math.max(0, t.hitFlash - dt); t.charge = Math.max(0, t.charge - dt * 4.5);
    const enemyTeam = t.team === 'blue' ? 'red' : 'blue';
    let target = null, best = 1e9;
    // Minions and champions shield heroes from tower fire.
    for (const e of aliveOf[enemyTeam]) {
      if (!e.alive || (e.kind !== 'minion' && e.kind !== 'champ')) continue;
      const d = Math.hypot(e.x - t.x, e.z - t.z);
      if (d <= 7.8 && d < best) { best = d; target = e; }
    }
    if (!target && player.alive && (enemyTeam === 'blue')) {
      const d = Math.hypot(player.x - t.x, player.z - t.z);
      if (d <= 7.8) target = player;
    }
    if (target && t.cd <= 0) {
      t.cd = .95; t.charge = 1;
      spawnOrb({ x: t.x, z: t.z, y: 4.52, targetX: target.x + (target === player ? (Math.random() - .5) * .45 : 0), targetZ: target.z, targetY: target === player ? 1.2 : midY(target), speed: 14.2, damage: 17, team: t.team, source: t, colorKey: t.team === 'red' ? 'red' : 'blue', radius: .58, range: 16, size: .28 });
      spriteBurst({ x: t.x, y: 4.5, z: t.z, map: T.star, color: t.team === 'blue' ? 0xbefcff : 0xffd0b8, size: 1.0, endSize: 3.8, life: .3, opacity: .95, spin: 4 });
      groundRing(t.x, t.z, TEAM_COLOR[t.team], 1.1, 3.6, .3, .55);
    }
    const pc = player.alive ? Math.hypot(player.x - t.x, player.z - t.z) : 99;
    t.model.parts.rangeMat.opacity = t.team === 'red'
      ? (pc < 10.5 ? .26 + .08 * Math.sin(time * 5 + t.phase) : .085)
      : (pc < 8.5 ? .16 : .06);
    t.model.animate(time, dt, { hitFlash: t.hitFlash, charge: t.charge, phase: t.phase });
    t.model.bar.set(t.hp / t.maxHp);
  }
}
function updateCoresVisual(dt, time) {
  for (const c of cores) {
    if (!c.alive) { if (c.light) c.light.intensity = Math.max(0, c.light.intensity - dt * 120); continue; }
    c.hitFlash = Math.max(0, c.hitFlash - dt); c.charge = Math.max(0, c.charge - dt * 3);
    const prot = isWarded(c.team);
    c.model.animate(time, dt, { protected: prot, hitFlash: c.hitFlash, charge: c.charge });
    c.model.bar.set(c.hp / c.maxHp);
    if (c.light) c.light.intensity = 42 + Math.sin(time * 2.4 + c.phase) * 14 + c.charge * 60;
  }
}

/* ───────────── champion AI ───────────── */
function respawnChamp(c) {
  const p0 = c.path[0];
  c.x = clamp(p0.x + (Math.random() - .5) * 1.5, -27, 27); c.z = p0.z + 1.4; c.hp = c.maxHp; c.alive = true; c.hitFlash = 0; c.stun = 0;
  c.attackCd = .8; c.attackAnim = 0; c.castAnim = 0; c.pathIndex = 1; c.fallback = null; c.respawnTimer = 0;
  c.model.root.visible = true; c.model.bar.set(1); c.model.root.position.set(c.x, 0, c.z);
  groundRing(c.x, c.z, 0xff756c, .8, 5.2, .55, .85); verticalBeam(c.x, c.z, 0xff8f7a, 1.1, 9, .5, .55);
  glowPool.burst(c.x, 1.0, c.z, HIT_COL.red, 18, { speed: 3.2, life: .8, size: .5, gravity: -1, up: 2.6 });
}
function updateChamps(dt, time) {
  for (const c of champs) {
    c.attackAnim = Math.max(0, c.attackAnim - dt / .5); c.castAnim = Math.max(0, c.castAnim - dt * 4.5);
    c.hitFlash = Math.max(0, c.hitFlash - dt); c.stun = Math.max(0, c.stun - dt); c.attackCd -= dt; c.moving = false;
    if (!c.alive) {
      c.respawnTimer -= dt; if (c.respawnTimer <= 0) respawnChamp(c); else { c.model.bar.tick(dt); continue; }
    }
    if (c.stun > 0) { syncChamp(c, dt, time); continue; }
    const R = c.def.range;
    let target = null, best = 1e9;
    for (const e of aliveOf.blue) {
      if (!e.alive) continue;
      if (e.kind === 'core' && isWarded('blue')) continue;
      const d = Math.hypot(e.x - c.x, e.z - c.z);
      let aggro = R + 1.0;
      if (e === player) aggro = c.def.kind === 'adept' ? 7.4 : 6.1;
      else if (e.kind === 'tower') aggro = R + 1.2;
      else if (e.kind === 'minion') aggro = 5.8;
      if (d > aggro) continue;
      const score = d + (e === player ? -1.5 : 0) + (e.kind === 'tower' ? .8 : 0) + (e.kind === 'core' ? 2 : 0);
      if (score < best) { best = score; target = e; }
    }
    if (target) {
      const dx = target.x - c.x, dz = target.z - c.z, d = Math.hypot(dx, dz) || 1;
      c.facing = angleLerp(c.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
      let range;
      if (target === player) range = R;
      else if (target.kind === 'tower') range = c.def.kind === 'adept' ? 5.2 : 3.35;
      else if (target.kind === 'core') range = c.def.kind === 'adept' ? 6.0 : 4.15;
      else range = c.def.kind === 'adept' ? 4.8 : 2.1 + (target.r || .5) * .5;
      if (d > range) {
        c.x += dx / d * c.def.speed * dt; c.z += dz / d * c.def.speed * dt; c.moving = true;
      } else if (c.attackCd <= 0) {
        c.attackCd = c.def.kind === 'adept' ? 1.5 : 1.08; c.attackAnim = 1;
        if (c.def.kind === 'adept') {
          c.castAnim = 1;
          spawnOrb({ x: c.x, z: c.z, y: 2.55, targetX: target.x + (target === player ? (Math.random() - .5) * .7 : 0), targetZ: target.z, targetY: target === player ? 1.2 : midY(target), speed: 11.5, damage: c.def.atk, team: 'red', source: c, colorKey: 'red', radius: .46, range: 15.5, size: .22 });
          spriteBurst({ x: c.x, y: 2.6, z: c.z, map: T.star, color: 0xffb36a, size: .8, endSize: 2.8, life: .28, opacity: .95, spin: 4 });
        } else {
          damageEntity(target, c.def.atk, c, { team: 'red' });
          const ang = Math.atan2(c.facing, 1) * 0;
          spriteBurst({ x: target.x, y: midY(target) + .2, z: target.z, map: T.slash, color: 0xff9a70, size: 1.8, endSize: 3.6, life: .25, opacity: .9, rotation: Math.atan2(-Math.sin(c.facing), Math.sin(c.facing + Math.PI / 2)), spin: -.8 });
          groundRing(target.x, target.z, 0xff756c, .5, 2.5, .28, .6);
        }
      }
    } else {
      // Advance down the lane. Once at the end, hunt remaining Azure towers.
      const path = c.path; let idx = Math.min(c.pathIndex, path.length - 1), wp = path[idx];
      let dx = wp.x - c.x, dz = wp.z - c.z, d = Math.hypot(dx, dz) || 1;
      if (d < 1.05 && c.pathIndex < path.length - 1) { c.pathIndex++; wp = path[c.pathIndex]; dx = wp.x - c.x; dz = wp.z - c.z; d = Math.hypot(dx, dz) || 1; }
      else if (d < 1.05 && c.pathIndex >= path.length - 1) {
        if (!c.fallback || !c.fallback.alive) {
          c.fallback = towers.filter(t => t.team === 'blue' && t.alive).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] || null;
        }
        if (c.fallback) { dx = c.fallback.x - c.x; dz = c.fallback.z - c.z; d = Math.hypot(dx, dz) || 1; }
      }
      if (d > .08) {
        c.x += dx / d * c.def.speed * dt; c.z += dz / d * c.def.speed * dt; c.moving = true;
        c.facing = angleLerp(c.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7));
      }
    }
    c.x = clamp(c.x, -28.6, 28.6); c.z = clamp(c.z, -28.6, 28.6);
    resolveStructures(c);
    syncChamp(c, dt, time);
  }
}
function syncChamp(c, dt, time) {
  c.model.root.position.set(c.x, 0, c.z); c.model.root.rotation.y = c.facing;
  c.model.animate(time, dt, { moving: c.moving, attackAnim: c.attackAnim, castAnim: c.castAnim, hitFlash: c.hitFlash, stun: c.stun });
  c.model.bar.set(c.hp / c.maxHp); c.model.bar.tick(dt);
}

/* ───────────── game flow ───────────── */
function endGame(winner) {
  if (state.gameOver) return;
  state.gameOver = true; state.winner = winner;
  state.manualPause = false; state.helpOpen = false; ui.helpPanel.classList.remove('open');
  resetInput(); reticle.visible = false; state.overlayShown = false;
  if (!state.endSub) state.endSub = winner === 'victory' ? 'Victory echoes through the Rift' : 'The Crimson tide sweeps the Rift';
  const delay = winner ? 780 : 650;
  setTimeout(showEndOverlay, delay);
}
function showEndOverlay() {
  if (state.overlayShown) return; state.overlayShown = true;
  const win = state.winner === 'victory';
  const title = $('goTitle'); title.textContent = win ? 'VICTORY' : 'DEFEAT'; title.className = win ? 'victory' : 'defeat';
  $('goSub').textContent = state.endSub; $('goCrest').textContent = state.endCrest || (win ? '★' : '✹');
  $('goCrest').style.color = win ? '#ffd36e' : '#ff8c84';
  const sec = Math.round(state.elapsed);
  $('goTime').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  $('goLevel').textContent = player.level; $('goKills').textContent = player.kills; $('goGold').textContent = player.gold;
  ui.gameover.classList.add('show');
}
$('goBtn').addEventListener('click', () => location.reload());

function decideOnTime() {
  const rc = cores.find(c => c.team === 'red'), bc = cores.find(c => c.team === 'blue');
  const redAlive = towers.filter(t => t.team === 'red' && t.alive).length, blueAlive = towers.filter(t => t.team === 'blue' && t.alive).length;
  const blueProgress = (1 - rc.hp / rc.maxHp) + (3 - redAlive) * .18 + state.kills.blue * .015;
  const redProgress = (1 - bc.hp / bc.maxHp) + (3 - blueAlive) * .18 + state.kills.red * .015;
  const win = blueProgress >= redProgress;
  state.endSub = win ? 'Time expires — Azure holds the Rift' : 'Time expires — Crimson controls the Rift';
  state.endCrest = win ? '★' : '✹';
  endGame(win ? 'victory' : 'defeat');
}

function updateGame(dt, time) {
  state.time = Math.max(0, state.time - dt); state.elapsed = time;
  state.hurt = Math.max(0, state.hurt - dt * 2.1);
  state.shake *= Math.exp(-dt * 6); if (state.shake < .006) state.shake = 0;
  if (state.time <= 0) { decideOnTime(); return; }
  gatherTargets();
  updatePlayer(dt, time);
  updateChamps(dt, time);
  updateMinions(dt, time);
  updateTowers(dt, time);
  updateZones(dt);
  updateProjectiles(dt);
  updateWaves(dt);
  updateCoresVisual(dt, time);
  tickBars(dt);
  // Reticle follows cursor and pulses when an ability is ready.
  if (input.mouse.active && input.hasAim && player.alive) {
    reticle.visible = true; reticle.position.set(input.aim.x, .09, input.aim.z);
    const s = 1 + Math.sin(time * 5) * .045; reticle.scale.setScalar(s);
    reticle.userData.rp.rotation.z = -time * .9;
    reticle.userData.rp.material.color.setHex(player.cd.q <= 0 ? 0x62f3ff : 0xc7a0ff);
  } else reticle.visible = false;
}

/* ───────────── HUD + minimap ───────────── */
const abilityEls = {};
for (const btn of abilityButtons) {
  const ab = btn.dataset.ab; abilityEls[ab] = { btn, overlay: btn.querySelector('.ab-cd'), cooling: null, text: '', cd: null };
}
let hintHidden = false;
if (isTouch) ui.controlsHint.innerHTML = 'Drag the <b>left stick</b> to move · Tap <b>abilities</b> to auto-aim · Hold <b>sword</b> to strike';

function fmtClock(sec) { sec = Math.max(0, Math.ceil(sec)); return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; }
function updateAbilityUi(ab) {
  const el = abilityEls[ab]; if (!el) return;
  const cd = player.cd[ab], max = player.maxCd[ab], cooling = cd > .02;
  if (el.cooling !== cooling) { el.cooling = cooling; el.btn.classList.toggle('cooling', cooling); }
  if (cooling) {
    const frac = clamp(cd / max, 0, 1).toFixed(3) + 'turn';
    if (el.frac !== frac) { el.frac = frac; el.btn.style.setProperty('--cd', frac); }
    const txt = cd >= 1 ? String(Math.ceil(cd)) : cd.toFixed(1);
    if (el.text !== txt) { el.text = txt; el.overlay.textContent = txt; }
  } else if (el.text !== '') { el.text = ''; el.overlay.textContent = ''; }
}
let lastHpPct = -1;
function updateHud() {
  const redTowers = towers.filter(t => t.team === 'red' && t.alive).length;
  const blueTowers = towers.filter(t => t.team === 'blue' && t.alive).length;
  const redCore = cores.find(c => c.team === 'red'), blueCore = cores.find(c => c.team === 'blue');
  setText(ui.blueScore, String(state.kills.blue)); setText(ui.redScore, String(state.kills.red));
  setText(ui.timer, fmtClock(state.time));
  ui.timer.style.color = state.time <= 30 ? '#ffb3a8' : '';
  // tower pips
  for (let i = 0; i < 3; i++) {
    const bt = towers[i], rt = towers[i + 3];
    ui.bluePips.children[i].classList.toggle('on', !!(bt && bt.alive));
    ui.redPips.children[i].classList.toggle('on', !!(rt && rt.alive));
  }
  // objective line
  let obj, mode = '';
  if (redTowers > 0) obj = `Shatter ${redTowers} Crimson tower${redTowers > 1 ? 's' : ''} to expose their Core`;
  else if (redCore && redCore.alive) obj = 'Crimson Core exposed — destroy it!';
  else obj = 'The Crimson Core is shattered';
  if (blueTowers === 0 && redTowers > 0 && blueCore && blueCore.alive) { obj += ' · Your Core is exposed!'; mode = 'lost'; }
  else if (redTowers === 0) mode = 'vulnerable';
  setText(ui.objective, obj); toggleClass(ui.objective, 'vulnerable', mode === 'vulnerable'); toggleClass(ui.objective, 'lost', mode === 'lost');
  // hero panel
  const pct = clamp(player.hp / player.maxHp, 0, 1);
  if (Math.abs(pct - lastHpPct) > .0005) {
    lastHpPct = pct; ui.hpBar.style.width = (pct * 100).toFixed(1) + '%'; ui.hpBar.classList.toggle('low', pct < .3);
  }
  setText(ui.hpText, `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`);
  ui.xpBar.style.width = clamp(player.xp / player.xpNext, 0, 1) * 100 + '%';
  setText(ui.levelBadge, `LV ${player.level}`);
  setText(ui.statAtk, String(player.atk)); setText(ui.statGold, String(player.gold)); setText(ui.statKills, String(player.kills)); setText(ui.statWave, String(state.wave));
  setText(ui.towerCount, `TOWERS ${3 - redTowers}/3`);
  // abilities
  for (const ab of ['q', 'e', 'r', 'f']) updateAbilityUi(ab);
  // respawn / pause
  let overlayOn = false, oTitle = '', oText = '';
  if (!state.gameOver && !state.helpOpen) {
    if (!player.alive) { overlayOn = true; oTitle = 'RESPAWNING'; oText = `Returning to the Rift in ${Math.max(1, Math.ceil(player.respawnTimer))}...`; }
    else if (state.manualPause) { overlayOn = true; oTitle = 'PAUSED'; oText = 'Press P or tap ? to return to the fight'; }
  }
  toggleClass(ui.respawn, 'show', overlayOn);
  if (overlayOn) { setText(ui.respawnTitle, oTitle); setText(ui.respawnText, oText); }
  // hurt vignette
  const low = player.alive ? clamp((.3 - pct) / .3, 0, 1) * (.12 + .05 * Math.sin(state.clock * 5)) : 0;
  const hurtAlpha = Math.min(.82, state.hurt + low);
  if (state.lastHurtAlpha !== hurtAlpha) { state.lastHurtAlpha = hurtAlpha; ui.hurt.style.opacity = hurtAlpha.toFixed(3); }
  if (!hintHidden && state.elapsed > (isTouch ? 12 : 10)) { hintHidden = true; ui.controlsHint.classList.add('hide'); }
}

const mini = $('minimap'), mctx = mini.getContext('2d');
const mt = (v) => 6 + (v + 28) / 56 * 292;
const miniBg = document.createElement('canvas'); miniBg.width = miniBg.height = 304;
(function drawMiniBg() {
  const x = miniBg.getContext('2d');
  x.fillStyle = '#0b2521'; x.fillRect(0, 0, 304, 304);
  // mottled jungle
  for (let i = 0; i < 46; i++) { x.fillStyle = i % 2 ? 'rgba(38,95,66,.20)' : 'rgba(9,28,31,.25)'; x.beginPath(); x.ellipse((i * 73) % 304, (i * 127) % 304, 18 + (i % 5) * 6, 12 + (i % 4) * 5, i, 0, TAU); x.fill(); }
  // river
  x.strokeStyle = '#17566a'; x.lineWidth = 26; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
  for (let xx = -30; xx <= 30; xx += 1.5) { const px = mt(xx), py = mt(riverZ(xx)); xx === -30 ? x.moveTo(px, py) : x.lineTo(px, py); }
  x.stroke();
  x.strokeStyle = 'rgba(111,230,235,.4)'; x.lineWidth = 2; x.setLineDash([8, 10]); x.stroke(); x.setLineDash([]);
  // lanes
  const drawLane = (pts, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => { const px = mt(p.x), py = mt(p.z); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
  for (const pts of visualLanes) drawLane(pts, 25, 'rgba(20,42,40,.85)');
  for (const pts of visualLanes) drawLane(pts, 20, '#4e6a62');
  for (const pts of visualLanes) drawLane(pts, 2, 'rgba(190,220,210,.18)');
  // base circles
  for (const c of coreDefs) { x.fillStyle = c.team === 'blue' ? 'rgba(60,190,220,.13)' : 'rgba(230,90,80,.13)'; x.beginPath(); x.arc(mt(c.x), mt(c.z), 30, 0, TAU); x.fill(); }
  // bridges
  for (const bx of [-14, 0, 14]) { x.fillStyle = '#8b765c'; const py = mt(riverZ(bx)); x.fillRect(mt(bx) - 11, py - 17, 22, 34); }
})();
function drawDiamond(x, px, py, r) { x.beginPath(); x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.closePath(); }
function updateMinimap() {
  const x = mctx; x.clearRect(0, 0, 304, 304); x.drawImage(miniBg, 0, 0);
  // event horizon zones
  for (const z of zones) {
    x.fillStyle = 'rgba(255,110,220,.16)'; x.strokeStyle = 'rgba(255,140,230,.7)'; x.lineWidth = 2;
    x.beginPath(); x.arc(mt(z.x), mt(z.z), z.radius / 56 * 292, 0, TAU); x.fill(); x.stroke();
  }
  // minions
  for (const m of minions) {
    if (!m.alive) continue; x.fillStyle = m.team === 'blue' ? '#6defff' : '#ff8078';
    x.beginPath(); x.arc(mt(m.x), mt(m.z), 2.2, 0, TAU); x.fill();
  }
  // towers
  for (const t of towers) {
    if (!t.alive) continue; const px = mt(t.x), py = mt(t.z), col = t.team === 'blue' ? '#6cf2ff' : '#ff7d73';
    x.save(); x.shadowColor = col; x.shadowBlur = 7; x.fillStyle = col; drawDiamond(x, px, py, 6); x.fill(); x.restore();
    x.strokeStyle = 'rgba(4,14,18,.85)'; x.lineWidth = 1.5; drawDiamond(x, px, py, 6); x.stroke();
  }
  // cores + ward rings
  for (const c of cores) {
    if (!c.alive) continue; const px = mt(c.x), py = mt(c.z), col = c.team === 'blue' ? '#52e6ff' : '#ff6f68', prot = isWarded(c.team);
    x.save(); x.shadowColor = col; x.shadowBlur = 12; x.fillStyle = col; drawDiamond(x, px, py, 10); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.85)'; drawDiamond(x, px, py, 4); x.fill();
    if (prot) { x.strokeStyle = col; x.globalAlpha = .55 + .25 * Math.sin(state.clock * 4); x.lineWidth = 2; x.beginPath(); x.arc(px, py, 15, 0, TAU); x.stroke(); x.globalAlpha = 1; }
  }
  // champions
  for (const c of champs) {
    if (!c.alive) continue; const px = mt(c.x), py = mt(c.z);
    x.save(); x.shadowColor = '#ff6b62'; x.shadowBlur = 8; x.fillStyle = '#ff6b62'; drawDiamond(x, px, py, 5); x.fill(); x.restore();
    x.strokeStyle = '#fff0e6'; x.lineWidth = 1.4; drawDiamond(x, px, py, 5); x.stroke();
  }
  // player
  if (player.alive) {
    const px = mt(player.x), py = mt(player.z), pulse = .5 + .5 * Math.sin(state.clock * 5);
    x.save(); x.shadowColor = '#62f3ff'; x.shadowBlur = 14;
    x.strokeStyle = 'rgba(160,250,255,.65)'; x.lineWidth = 2; x.beginPath(); x.arc(px, py, 9 + pulse * 3, 0, TAU); x.stroke();
    x.fillStyle = '#eaffff'; x.beginPath(); x.arc(px, py, 5.4, 0, TAU); x.fill();
    x.fillStyle = '#3bcfe8'; x.beginPath(); x.arc(px, py, 3.2, 0, TAU); x.fill();
    x.restore();
  }
}

/* ───────────── main loop ───────────── */
if (!state.clock) state.clock = 0;
stage.updateCamera(player.x, player.z, 0, 0, true);
spawnWave(); state.waveTimer = 13.2;
updateAimPoint();
let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, Math.max(.001, (now - lastFrame) / 1000)); lastFrame = now;
  const paused = state.helpOpen || state.manualPause;
  if (!paused) {
    state.clock += dt;
    if (!state.gameOver) updateGame(dt, state.clock);
    else { state.shake *= Math.exp(-dt * 5); state.hurt = Math.max(0, state.hurt - dt * 2.2); }
    updateFx(dt); glowPool.update(dt); starPool.update(dt);
    updateWorld(stage, state.clock, dt);
    if (state.gameOver) { reticle.visible = false; }
  }
  stage.updateCamera(player.x, player.z, dt, paused ? 0 : state.shake);
  if (!paused && input.mouse.active) {
    raycaster.setFromCamera(input.mouse.ndc, stage.camera);
    if (raycaster.ray.intersectPlane(aimPlane, aimPoint)) { input.aim.x = clamp(aimPoint.x, -28, 28); input.aim.z = clamp(aimPoint.z, -28, 28); input.hasAim = true; }
  }
  updateMinimap(); updateHud();
  stage.renderer.render(scene, stage.camera);
  if (!state.booted) {
    state.booted = true; const boot = $('boot'); boot.classList.add('hide'); setTimeout(() => boot.remove(), 750);
  }
}
// Debug/automation handle (state is read-only for tooling; gameplay uses the same objects).
window.__rift = { player, state, towers, cores, champs, minions, zones, projectiles, castAbility, tryBasicAttack, endGame };
requestAnimationFrame(frame);
