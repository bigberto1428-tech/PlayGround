import * as THREE from '../vendor/three.module.min.js';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .3, ...o });
const mesh = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };
function add(parent, ...ms) { for (const m of ms) parent.add(m); return ms[0]; }
function pos(m, x, y, z) { m.position.set(x, y, z); return m; }
function rot(m, x, y, z) { m.rotation.set(x, y, z); return m; }
function scl(m, x, y, z) { m.scale.set(x, y, z); return m; }

const TEAM = {
  blue: { main: 0x37c8e8, deep: 0x176583, glow: 0x55efff, bright: 0xb8fbff, rim: 0x8ff8ff, eye: 0xffe07a, dark: 0x11384c, css: '#62f3ff' },
  red:  { main: 0xff5f58, deep: 0x8f2834, glow: 0xff6f5e, bright: 0xffc0a4, rim: 0xff8a5e, eye: 0xffe07a, dark: 0x4a1522, css: '#ff7c73' },
};

/* ───────────── health bars ───────────── */
export function createBar(color = '#62f3ff', width = 2.7) {
  const c = document.createElement('canvas'); c.width = 192; c.height = 24; const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false });
  const sprite = new THREE.Sprite(mat); sprite.scale.set(width, width * .125, 1); sprite.renderOrder = 50;
  let lastPct = -1, flash = 0;
  function draw(pct) {
    x.clearRect(0, 0, 192, 24);
    x.fillStyle = 'rgba(2,10,14,.88)'; x.beginPath(); x.roundRect(2, 4, 188, 16, 5); x.fill();
    x.strokeStyle = 'rgba(220,245,240,.4)'; x.lineWidth = 2; x.stroke();
    const w = Math.max(0, Math.min(1, pct)) * 180;
    if (w > 0) {
      const g = x.createLinearGradient(8, 0, 8 + w, 0);
      g.addColorStop(0, color); g.addColorStop(.55, flash > 0 ? '#ffffff' : color); g.addColorStop(1, '#f0fffc');
      x.fillStyle = g; x.beginPath(); x.roundRect(6, 7, w, 10, 3); x.fill();
    }
    x.fillStyle = 'rgba(255,255,255,.24)'; x.beginPath(); x.roundRect(8, 8, Math.max(0, w - 4), 2.5, 2); x.fill();
    tex.needsUpdate = true;
  }
  draw(1);
  return {
    sprite, mat, tex,
    set(pct) { pct = Math.round(clamp(pct, 0, 1) * 100) / 100; if (pct !== lastPct) { lastPct = pct; draw(pct); } },
    flash() { flash = .14; draw(lastPct < 0 ? 1 : lastPct); },
    tick(dt) { if (flash > 0) { flash -= dt; if (flash <= 0) draw(lastPct < 0 ? 1 : lastPct); } },
  };
}

/* ───────────── HERO: Lyra, the Riftblade ───────────── */
export function createHeroModel(stage) {
  const T = stage.textures;
  const root = new THREE.Group(), visual = new THREE.Group(); root.add(visual);
  const cyan = 0x62f3ff;

  const ring = mesh(new THREE.RingGeometry(.92, 1.06, 48), new THREE.MeshBasicMaterial({ color: cyan, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }), false);
  ring.rotation.x = -Math.PI / 2; ring.position.y = .065; ring.renderOrder = 4; root.add(ring);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: cyan, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false }));
  aura.scale.set(3.2, 3.2, 1); aura.position.y = .35; root.add(aura);

  const body = new THREE.Group(); body.position.y = 1.08; visual.add(body);

  const armor = std(0x155e6c, { metalness: .55, roughness: .38, emissive: 0x0a3f4c, emissiveIntensity: .65 });
  const armorDark = std(0x0d3542, { metalness: .5, roughness: .48 });
  const gold = std(0xe0aa45, { metalness: .82, roughness: .28, emissive: 0x5a3408, emissiveIntensity: .55 });
  const silver = std(0xe6fbff, { metalness: .85, roughness: .2, emissive: 0x54dff2, emissiveIntensity: .52 });
  const skin = std(0xf1c5a1, { metalness: .05, roughness: .7 });
  const dark = std(0x0a1d24, { metalness: .15, roughness: .6 });
  const glowMat = std(0x8ff8ff, { emissive: 0x62f3ff, emissiveIntensity: 2.5, metalness: .2, roughness: .25 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x0b6f80, emissive: 0x064c63, emissiveIntensity: 1.0, roughness: .72, metalness: .05, side: THREE.DoubleSide });

  // Flowing cape (behind the body, toward local -Z).
  const capeGeo = new THREE.PlaneGeometry(1.0, 1.55, 6, 10); capeGeo.translate(0, -.775, 0);
  const capeBase = capeGeo.attributes.position.array.slice();
  const cape = mesh(capeGeo, cloth, true); cape.position.set(0, .62, -.28); body.add(cape);

  // Robe / torso.
  add(body,
    pos(mesh(new THREE.CylinderGeometry(.34, .62, .95, 8), armor), 0, -.42, 0),
    pos(mesh(new THREE.TorusGeometry(.57, .036, 6, 22), gold), 0, -.875, 0).rotateX(Math.PI / 2),
    pos(mesh(new THREE.CylinderGeometry(.39, .33, .68, 8), armorDark), 0, .28, 0),
    pos(mesh(new THREE.TorusGeometry(.35, .05, 6, 20), gold), 0, .02, 0).rotateX(Math.PI / 2),
    pos(scl(mesh(new THREE.OctahedronGeometry(.17, 0), glowMat), .85, 1.25, .5), 0, .48, .32),
  );
  // Armored waist plates.
  for (const sx of [-1, 1]) {
    add(body, pos(rot(mesh(new THREE.ConeGeometry(.2, .52, 4), gold), Math.PI, 0, sx * .2), sx * .37, -.06, .14));
  }
  // Shoulders and arms.
  for (const sx of [-1, 1]) {
    add(body, pos(scl(mesh(new THREE.SphereGeometry(.23, 12, 8), gold), 1.12, .75, 1.0), sx * .5, .55, 0));
    add(body, pos(rot(mesh(new THREE.CylinderGeometry(.085, .11, .52, 6), armorDark), 0, 0, sx * -.18), sx * .55, .24, .05));
    // Valkyrie wing blades.
    add(body, pos(rot(mesh(new THREE.ConeGeometry(.085, .92, 4), silver), -.42, 0, sx * .62), sx * .4, .74, -.19));
  }
  const buckler = new THREE.Group(); buckler.position.set(-.58, .32, .22); body.add(buckler);
  add(buckler, mesh(new THREE.TorusGeometry(.29, .05, 8, 24), gold), pos(scl(mesh(new THREE.OctahedronGeometry(.14, 0), glowMat), .9, 1.1, .45), 0, 0, 0));
  buckler.rotation.y = -.35;

  // Head, hood, tiara, face.
  const head = new THREE.Group(); head.position.set(0, 1.0, .02); body.add(head);
  add(head, pos(mesh(new THREE.SphereGeometry(.27, 16, 12), skin), 0, 0, .02));
  add(head, pos(mesh(new THREE.SphereGeometry(.305, 14, 10, 0, TAU, 0, Math.PI * .58), armorDark), 0, .02, -.03));
  add(head, pos(mesh(new THREE.TorusGeometry(.27, .038, 6, 22), gold), 0, .07, 0).rotateX(Math.PI / 2));
  add(head, pos(scl(mesh(new THREE.OctahedronGeometry(.085, 0), glowMat), .8, 1.25, .5), 0, .11, .28));
  for (const sx of [-1, 1]) add(head, pos(mesh(new THREE.SphereGeometry(.033, 8, 6), dark, false), sx * .09, -.015, .26));
  add(head, pos(mesh(new THREE.ConeGeometry(.055, .32, 4), silver), -.26, .1, -.02).rotateZ(.9));
  add(head, pos(mesh(new THREE.ConeGeometry(.055, .32, 4), silver), .26, .1, -.02).rotateZ(-.9));
  // Glowing ponytail.
  const tail = new THREE.Group(); tail.position.set(0, .05, -.26); head.add(tail);
  const tailMat = std(0xbdfcff, { emissive: 0x48e4f5, emissiveIntensity: 1.6, roughness: .35, metalness: .1 });
  const tailPts = [[0, 0, 0, .15], [0, -.1, -.2, .125], [0, -.23, -.4, .105], [0, -.36, -.58, .085], [0, -.47, -.72, .06]];
  for (const [x, y, z, r] of tailPts) add(tail, pos(mesh(new THREE.SphereGeometry(r, 10, 8), tailMat), x, y, z));

  // Sword (forward along +Z, held at the right hip).
  const swordPivot = new THREE.Group(); swordPivot.position.set(.52, .42, .12); body.add(swordPivot);
  add(swordPivot,
    rot(mesh(new THREE.CylinderGeometry(.055, .07, .52, 6), gold), Math.PI / 2, 0, 0).translateZ(-.08),
    pos(mesh(new THREE.BoxGeometry(.52, .11, .15), gold), 0, 0, .2),
    pos(mesh(new THREE.SphereGeometry(.085, 8, 6), gold), 0, 0, -.36),
  );
  const blade = mesh(new THREE.CylinderGeometry(.035, .2, 2.08, 4, 1), silver);
  blade.rotation.x = Math.PI / 2; blade.rotation.z = Math.PI / 4; blade.position.set(0, 0, 1.24); swordPivot.add(blade);
  add(swordPivot, pos(mesh(new THREE.BoxGeometry(.06, .04, 1.92), glowMat), 0, .045, 1.22));
  const bladeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: cyan, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
  bladeGlow.scale.set(1.45, 2.9, 1); bladeGlow.position.set(0, .12, 1.35); swordPivot.add(bladeGlow);

  const bar = createBar(TEAM.blue.css, 2.6); bar.sprite.position.y = 3.0; root.add(bar.sprite);

  function animate(time, dt, s) {
    const run = s.moving ? 1 : 0, atk = s.attackAnim || 0, cast = s.castAnim || 0, dash = s.dash ? 1 : 0;
    body.position.y = 1.08 + Math.sin(time * 2.6) * .028 + Math.abs(Math.sin(time * 11.5)) * .075 * run - dash * .22;
    body.rotation.x = run * .11 + dash * .58 - cast * .1;
    body.rotation.z = run * Math.sin(time * 11.5) * .045 + Math.sin(time * 2.1) * .012 + (s.stun > 0 ? Math.sin(time * 35) * .12 : 0);
    const p = 1 - atk;
    body.rotation.y = atk > 0 ? Math.sin(p * Math.PI) * .34 : 0;

    // Sword: dramatic sweeping arc on attack, raised for spells, swept back for dash.
    let rx = -.14, ry = .38, rz = 0;
    if (atk > 0) {
      ry = .22 + Math.cos(p * Math.PI) * 1.05;
      rx = -.16 - Math.sin(p * Math.PI) * .42;
      rz = Math.sin(p * Math.PI) * .3;
    }
    if (cast > 0) { rx -= cast * .92; ry -= cast * .28; }
    if (dash) { rx = .48; ry = -.5; }
    if (s.stun > 0) { rx += .2; ry = .1; }
    swordPivot.rotation.set(rx, ry, rz + Math.sin(time * 2.2) * .025);

    const gp = .5 + .5 * Math.sin(time * 4.2);
    glowMat.emissiveIntensity = 2.1 + gp * .7 + atk * 1.8 + cast * 1.6;
    bladeGlow.material.opacity = .42 + gp * .16 + atk * .25 + cast * .25;
    bladeGlow.scale.x = 1.45 + atk * .5; bladeGlow.scale.y = 2.9 + atk * .6;

    // Cape cloth wave.
    const cp = capeGeo.attributes.position, arr = cp.array;
    for (let i = 0; i < cp.count; i++) {
      const bx = capeBase[i * 3], by = capeBase[i * 3 + 1];
      const w = clamp(-by / 1.55, 0, 1);
      arr[i * 3] = bx * (1 + w * .18) + Math.sin(time * 5.2 - w * 4.2) * .05 * w;
      arr[i * 3 + 2] = (-.02 - w * .2) + Math.sin(time * 6 - w * 4.5 + bx * 2.4) * .1 * w + run * Math.sin(time * 12 - w * 5) * .06 * w - dash * .42 * w;
    }
    cp.needsUpdate = true;

    tail.rotation.x = .22 + Math.sin(time * 3.1) * .13 - run * .3 - dash * .25;
    tail.rotation.y = Math.sin(time * 2.4) * .34 + run * Math.sin(time * 11) * .22;
    buckler.rotation.y = -.35 + Math.sin(time * 2.2) * .08;
    ring.material.opacity = .42 + gp * .16;
    ring.scale.setScalar(1 + Math.sin(time * 3.2) * .035 + dash * .18);
    aura.material.opacity = .23 + gp * .09;
    const hs = s.hitFlash > 0 ? 1 + Math.sin(s.hitFlash * 60) * .045 : 1;
    visual.scale.setScalar(hs);
  }
  return { root, visual, bar, parts: { body, swordPivot, cape, tail, bladeGlow, ring, aura }, animate };
}

/* ───────────── LANE MINIONS: hover sprites ───────────── */
export function createMinionModel(stage, team, phase = 0) {
  const P = TEAM[team], T = stage.textures;
  const root = new THREE.Group(), visual = new THREE.Group(); root.add(visual);
  const bodyMat = std(P.main, { emissive: P.glow, emissiveIntensity: 1.0, roughness: .34, metalness: .3, flatShading: true });
  const rimMat = std(P.bright, { emissive: P.glow, emissiveIntensity: 2.2, roughness: .3, metalness: .2, flatShading: true });
  const finMat = std(P.deep, { emissive: P.glow, emissiveIntensity: .55, roughness: .45, metalness: .35, flatShading: true });
  const eyeMat = std(P.eye, { emissive: P.eye, emissiveIntensity: 2.6, roughness: .2 });

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: P.glow, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(2.3, 2.3, 1); glow.position.y = .35; root.add(glow);
  const ringG = mesh(new THREE.RingGeometry(.62, .72, 28), new THREE.MeshBasicMaterial({ color: P.glow, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }), false);
  ringG.rotation.x = -Math.PI / 2; ringG.position.y = .06; root.add(ringG);

  const body = new THREE.Group(); body.position.y = .86; visual.add(body);
  add(body, mesh(new THREE.IcosahedronGeometry(.42, 0), bodyMat));
  add(body, pos(scl(mesh(new THREE.OctahedronGeometry(.19, 0), rimMat), 1.15, 1, .6), 0, .03, .04));
  // Eyes on the local +Z face.
  for (const sx of [-1, 1]) add(body, pos(mesh(new THREE.SphereGeometry(.07, 8, 6), eyeMat, false), sx * .135, .08, .37));
  // Little horns and side fins.
  for (const sx of [-1, 1]) {
    add(body, pos(rot(mesh(new THREE.ConeGeometry(.075, .32, 4), rimMat), 0, 0, sx * -.45), sx * .24, .4, .02));
    add(body, pos(scl(rot(mesh(new THREE.OctahedronGeometry(.22, 0), finMat), 0, 0, sx * .6), .45, 1.15, .8), sx * .5, .02, -.08));
  }
  const halo = new THREE.Group(); halo.rotation.x = 1.08; halo.rotation.z = .3; body.add(halo);
  add(halo, mesh(new THREE.TorusGeometry(.56, .045, 6, 22), rimMat));
  const orbit = new THREE.Group(); body.add(orbit);
  for (const sx of [-1, 1]) add(orbit, pos(mesh(new THREE.OctahedronGeometry(.09, 0), rimMat, false), sx * .62, .24, 0));
  const bar = createBar(P.css, 1.5); bar.sprite.position.y = 1.8; root.add(bar.sprite);

  function animate(time, dt, s) {
    const bob = Math.sin(time * 3.2 + phase) * .12;
    body.position.y = .86 + bob - (s.attackLunge || 0) * .08;
    body.rotation.y = Math.sin(time * 1.4 + phase) * .18;
    body.rotation.z = Math.sin(time * 2.1 + phase * 1.7) * .08 + (s.stun > 0 ? Math.sin(time * 30 + phase) * .25 : 0);
    body.rotation.x = -.08 + (s.attackLunge || 0) * .35;
    body.position.z = (s.attackLunge || 0) * .32;
    halo.rotation.z = time * 1.8 + phase;
    halo.rotation.y = Math.sin(time * 1.5 + phase) * .3;
    orbit.rotation.y = time * 2.6 + phase; orbit.rotation.x = Math.sin(time * 1.7 + phase) * .5;
    const pulse = .5 + .5 * Math.sin(time * 4 + phase);
    glow.material.opacity = .24 + pulse * .15;
    glow.scale.setScalar(2.2 + pulse * .35);
    ringG.scale.setScalar(1 + pulse * .08);
    ringG.material.opacity = .42 + pulse * .2;
    const hs = s.hitFlash > 0 ? 1 + Math.sin(s.hitFlash * 65) * .12 : 1;
    visual.scale.setScalar(hs);
  }
  return { root, visual, bar, parts: { body, halo, orbit, glow }, animate };
}

/* ───────────── TOWERS ───────────── */
export function createTowerModel(stage, team) {
  const P = TEAM[team], T = stage.textures;
  const root = new THREE.Group(), visual = new THREE.Group(); root.add(visual);
  const stone = std(0x3d555a, { roughness: .7, metalness: .25, flatShading: true });
  const stoneDark = std(0x253b40, { roughness: .78, metalness: .22, flatShading: true });
  const gold = std(0xe3b056, { metalness: .82, roughness: .3, emissive: 0x5b3408, emissiveIntensity: .55 });
  const trim = std(P.bright, { emissive: P.glow, emissiveIntensity: 2.3, metalness: .35, roughness: .25 });
  const crystalMat = std(P.main, { emissive: P.glow, emissiveIntensity: 2.0, roughness: .16, metalness: .25, flatShading: true });
  const coreMat = std(0xffffff, { emissive: P.bright, emissiveIntensity: 3.0, roughness: .1 });

  const runeMat = new THREE.MeshBasicMaterial({ map: T.rune, color: P.glow, transparent: true, opacity: .34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const rune = mesh(new THREE.PlaneGeometry(5.8, 5.8), runeMat, false); rune.rotation.x = -Math.PI / 2; rune.position.y = .085; rune.renderOrder = 3; root.add(rune);
  const rangeMat = new THREE.MeshBasicMaterial({ color: P.glow, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const rangeRing = mesh(new THREE.RingGeometry(7.6, 7.82, 72), rangeMat, false); rangeRing.rotation.x = -Math.PI / 2; rangeRing.position.y = .07; rangeRing.renderOrder = 2; root.add(rangeRing);

  add(visual,
    pos(mesh(new THREE.CylinderGeometry(1.55, 1.95, .5, 8), stoneDark), 0, .25, 0),
    pos(mesh(new THREE.CylinderGeometry(1.12, 1.35, .36, 8), stone), 0, .68, 0),
    pos(mesh(new THREE.TorusGeometry(1.5, .07, 6, 22), gold), 0, .52, 0).rotateX(Math.PI / 2),
    pos(mesh(new THREE.CylinderGeometry(.34, .72, 2.9, 6), stone), 0, 2.15, 0),
    pos(mesh(new THREE.CylinderGeometry(.5, .56, .2, 6), trim), 0, 1.28, 0),
    pos(mesh(new THREE.CylinderGeometry(.43, .5, .16, 6), trim), 0, 2.5, 0),
    pos(mesh(new THREE.CylinderGeometry(.62, .7, .28, 6), stoneDark), 0, 3.67, 0),
  );
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + Math.PI / 4;
    add(visual, pos(rot(mesh(new THREE.ConeGeometry(.23, 1.25, 4), stone), 0, 0, .0), Math.cos(a) * .72, 1.65, Math.sin(a) * .72)).lookAt ? 0 : 0;
    const fin = visual.children[visual.children.length - 1];
    fin.rotation.set(Math.sin(a) * .16, -a, -Math.cos(a) * .16);
  }

  const beacon = new THREE.Group(); beacon.position.y = 4.45; visual.add(beacon);
  const crystal = mesh(new THREE.OctahedronGeometry(.58, 0), crystalMat); crystal.scale.set(1, 1.8, 1); beacon.add(crystal);
  const inner = mesh(new THREE.OctahedronGeometry(.27, 0), coreMat, false); inner.scale.set(1, 1.9, 1); beacon.add(inner);
  const halo = mesh(new THREE.TorusGeometry(1.05, .06, 8, 38), gold); halo.rotation.x = Math.PI / 2; beacon.add(halo);
  const halo2 = mesh(new THREE.TorusGeometry(.84, .04, 6, 32), trim); halo2.rotation.set(.7, 0, .3); beacon.add(halo2);
  const orbit = new THREE.Group(); beacon.add(orbit);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3; add(orbit, pos(mesh(new THREE.OctahedronGeometry(.12, 0), trim, false), Math.cos(a) * 1.32, Math.sin(a * 2) * .25, Math.sin(a) * 1.32)); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: P.glow, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(5.2, 5.2, 1); glow.position.y = 4.45; visual.add(glow);

  const bar = createBar(P.css, 3.1); bar.sprite.position.y = 6.6; root.add(bar.sprite);

  function animate(time, dt, s) {
    beacon.rotation.y = time * .75;
    crystal.position.y = Math.sin(time * 1.7 + (s.phase || 0)) * .12;
    inner.rotation.y = -time * 1.2; inner.position.y = crystal.position.y;
    halo.rotation.z = time * .9; halo2.rotation.y = time * 1.1;
    orbit.rotation.y = -time * 1.5; orbit.rotation.x = Math.sin(time * .8) * .28;
    const pulse = .5 + .5 * Math.sin(time * 3 + (s.phase || 0));
    rune.rotation.z = time * .22; runeMat.opacity = .27 + pulse * .12;
    crystalMat.emissiveIntensity = (s.charge || 0) > 0 ? 4.2 : 1.8 + pulse * .7;
    glow.material.opacity = .4 + pulse * .16 + (s.charge || 0) * .3;
    glow.scale.setScalar(4.9 + pulse * .5 + (s.charge || 0) * 1.5);
    const hs = s.hitFlash > 0 ? 1 + Math.sin(s.hitFlash * 55) * .025 : 1;
    visual.scale.setScalar(hs);
  }
  return { root, visual, bar, parts: { rune, rangeRing, rangeMat, beacon, crystal, glow }, animate };
}

/* ───────────── CORES ───────────── */
export function createCoreModel(stage, team) {
  const P = TEAM[team], T = stage.textures;
  const root = new THREE.Group(), visual = new THREE.Group(); root.add(visual);
  const stone = std(0x2e484d, { roughness: .7, metalness: .28, flatShading: true });
  const stoneDark = std(0x1c3237, { roughness: .8, metalness: .2, flatShading: true });
  const gold = std(0xe3b056, { metalness: .82, roughness: .3, emissive: 0x5b3408, emissiveIntensity: .55 });
  const trim = std(P.bright, { emissive: P.glow, emissiveIntensity: 2.2, metalness: .35, roughness: .25 });
  const crystalMat = std(P.main, { emissive: P.glow, emissiveIntensity: 2.0, roughness: .14, metalness: .25, flatShading: true });
  const coreMat = std(0xffffff, { emissive: P.bright, emissiveIntensity: 3.0, roughness: .1 });

  const runeMat = new THREE.MeshBasicMaterial({ map: T.rune, color: P.glow, transparent: true, opacity: .38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const rune = mesh(new THREE.PlaneGeometry(10.2, 10.2), runeMat, false); rune.rotation.x = -Math.PI / 2; rune.position.y = .09; rune.renderOrder = 3; root.add(rune);
  add(visual,
    pos(mesh(new THREE.CylinderGeometry(3.0, 3.5, .5, 8), stoneDark), 0, .25, 0),
    pos(mesh(new THREE.CylinderGeometry(2.2, 2.65, .46, 8), stone), 0, .7, 0),
    pos(mesh(new THREE.CylinderGeometry(1.55, 1.95, .42, 8), stoneDark), 0, 1.12, 0),
    pos(mesh(new THREE.TorusGeometry(2.85, .08, 6, 26), gold), 0, .52, 0).rotateX(Math.PI / 2),
    pos(mesh(new THREE.TorusGeometry(2.1, .07, 6, 24), trim), 0, .95, 0).rotateX(Math.PI / 2),
    pos(mesh(new THREE.CylinderGeometry(1.05, 1.45, .5, 6), stone), 0, 1.55, 0),
  );
  // Four small guardian obelisks with glowing caps.
  const caps = [];
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + Math.PI / 4, ox = Math.cos(a) * 2.35, oz = Math.sin(a) * 2.35;
    const ob = mesh(new THREE.CylinderGeometry(.2, .34, 1.75, 4), stone); pos(ob, ox, 1.55, oz); ob.rotation.y = -a; visual.add(ob);
    const cap = mesh(new THREE.OctahedronGeometry(.2, 0), trim, false); pos(cap, ox, 2.65, oz); cap.scale.set(1, 1.5, 1); visual.add(cap); caps.push({ m: cap, ph: i });
  }

  const crystalGroup = new THREE.Group(); crystalGroup.position.y = 4.25; visual.add(crystalGroup);
  const crystal = mesh(new THREE.OctahedronGeometry(1.15, 0), crystalMat); crystal.scale.set(1, 1.85, 1); crystalGroup.add(crystal);
  const inner = mesh(new THREE.OctahedronGeometry(.55, 0), coreMat, false); inner.scale.set(1, 1.9, 1); crystalGroup.add(inner);
  const halo = mesh(new THREE.TorusGeometry(2.1, .085, 8, 44), gold); halo.rotation.x = Math.PI / 2; crystalGroup.add(halo);
  const halo2 = mesh(new THREE.TorusGeometry(1.72, .055, 8, 40), trim); halo2.rotation.set(.75, 0, .4); crystalGroup.add(halo2);
  const orbit = new THREE.Group(); crystalGroup.add(orbit);
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4;
    const shard = mesh(new THREE.OctahedronGeometry(.28, 0), crystalMat); shard.scale.set(.7, 1.7, .7);
    pos(shard, Math.cos(a) * 2.55, Math.sin(a * 1.7) * .45, Math.sin(a) * 2.55); orbit.add(shard);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: P.glow, transparent: true, opacity: .52, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(10, 10, 1); glow.position.y = 4.25; visual.add(glow);

  // Hexagonal ward that protects the core while its towers stand.
  const ward = new THREE.Group(); ward.position.y = 4.0; visual.add(ward);
  const wardWire = mesh(new THREE.IcosahedronGeometry(3.35, 1), new THREE.MeshBasicMaterial({ color: P.glow, wireframe: true, transparent: true, opacity: .26, blending: THREE.AdditiveBlending, depthWrite: false }), false); ward.add(wardWire);
  const wardShell = mesh(new THREE.SphereGeometry(3.25, 28, 18), new THREE.MeshBasicMaterial({ color: P.main, transparent: true, opacity: .055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), false); ward.add(wardShell);
  const wardRune = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.rune, color: P.glow, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, rotation: 0 }));
  wardRune.scale.set(6.9, 6.9, 1); ward.add(wardRune);
  const bar = createBar(P.css, 4.4); bar.sprite.position.y = 8.3; root.add(bar.sprite);

  function animate(time, dt, s) {
    crystalGroup.rotation.y = time * .35;
    crystalGroup.position.y = 4.25 + Math.sin(time * 1.4) * .18;
    inner.rotation.y = -time * 1.1; inner.position.y = crystalGroup.position.y;
    halo.rotation.z = time * .55; halo2.rotation.y = time * .8;
    orbit.rotation.y = -time * .9; orbit.rotation.x = Math.sin(time * .6) * .22;
    rune.rotation.z = time * .13; runeMat.opacity = .3 + .1 * Math.sin(time * 2);
    for (const c of caps) c.m.rotation.y = time * 1.2 + c.ph;
    const pulse = .5 + .5 * Math.sin(time * 2.6);
    crystalMat.emissiveIntensity = (s.charge || 0) > 0 ? 4.2 : 1.9 + pulse * .8;
    glow.material.opacity = .4 + pulse * .15 + (s.charge || 0) * .3;
    glow.scale.setScalar(9.5 + pulse * .8 + (s.charge || 0) * 2);
    ward.rotation.y = time * .25; ward.rotation.x = Math.sin(time * .5) * .08;
    wardWire.material.opacity = s.protected ? .2 + pulse * .12 : 0;
    wardShell.material.opacity = s.protected ? .045 + pulse * .025 : 0;
    wardRune.material.opacity = s.protected ? .25 + pulse * .12 : 0;
    wardRune.material.rotation = time * .2;
    ward.visible = s.protected;
    const hs = s.hitFlash > 0 ? 1 + Math.sin(s.hitFlash * 55) * .022 : 1;
    visual.scale.setScalar(hs);
  }
  return { root, visual, bar, parts: { rune, ward, crystalGroup, glow }, animate };
}

/* ───────────── ENEMY CHAMPIONS ───────────── */
export function createChampionModel(stage, kind) {
  const T = stage.textures, P = TEAM.red;
  const root = new THREE.Group(), visual = new THREE.Group(); root.add(visual);
  const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff5c58, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowSprite.scale.set(3.4, 3.4, 1); glowSprite.position.y = .4; root.add(glowSprite);
  const ring = mesh(new THREE.RingGeometry(.95, 1.08, 40), new THREE.MeshBasicMaterial({ color: 0xff6b62, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }), false);
  ring.rotation.x = -Math.PI / 2; ring.position.y = .065; ring.renderOrder = 4; root.add(ring);
  const body = new THREE.Group(); visual.add(body);

  if (kind === 'adept') {
    body.position.y = 1.25;
    const robeMat = std(0x7d2350, { emissive: 0xd92b67, emissiveIntensity: .55, roughness: .62, metalness: .12, flatShading: true });
    const hoodMat = std(0x2b1735, { roughness: .7, metalness: .15, flatShading: true });
    const gold = std(0xd9a24e, { metalness: .8, roughness: .3, emissive: 0x5c2b08, emissiveIntensity: .6 });
    const fire = std(0xffc46a, { emissive: 0xff6a3c, emissiveIntensity: 2.8, roughness: .2 });
    add(body,
      pos(mesh(new THREE.ConeGeometry(.56, 1.45, 7), robeMat), 0, -.12, 0),
      pos(mesh(new THREE.TorusGeometry(.37, .055, 6, 20), gold), 0, .58, 0).rotateX(Math.PI / 2),
      pos(mesh(new THREE.SphereGeometry(.33, 14, 10), hoodMat), 0, .82, -.02),
      pos(mesh(new THREE.ConeGeometry(.2, .5, 5), hoodMat), 0, 1.22, -.12).rotateX(-.35),
      pos(mesh(new THREE.SphereGeometry(.21, 12, 8), std(0x090b12, { roughness: .9 })), 0, .82, .17),
    );
    for (const sx of [-1, 1]) {
      add(body, pos(mesh(new THREE.SphereGeometry(.055, 8, 6), fire, false), sx * .085, .85, .35));
      add(body, pos(rot(mesh(new THREE.ConeGeometry(.12, .42, 4), gold), 0, 0, sx * .7), sx * .5, .68, 0));
    }
    const staffPivot = new THREE.Group(); staffPivot.position.set(.58, .3, .16); body.add(staffPivot);
    add(staffPivot, rot(mesh(new THREE.CylinderGeometry(.045, .06, 2.25, 6), gold), .22, 0, -.12).translateY(.55));
    const orb = mesh(new THREE.OctahedronGeometry(.25, 1), fire); orb.position.set(-.14, 1.72, .28); staffPivot.add(orb);
    const orbRing = mesh(new THREE.TorusGeometry(.38, .035, 6, 24), std(0xffd27a, { emissive: 0xff7a3c, emissiveIntensity: 2.4 })); orbRing.position.copy(orb.position); orbRing.rotation.x = 1.1; staffPivot.add(orbRing);
    const orbit = new THREE.Group(); orbit.position.y = .55; body.add(orbit);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; add(orbit, pos(mesh(new THREE.OctahedronGeometry(.1, 0), fire, false), Math.cos(a) * .95, Math.sin(a * 2) * .35, Math.sin(a) * .95)); }
    const bar = createBar(P.css, 2.6); bar.sprite.position.y = 3.25; root.add(bar.sprite);

    function animate(time, dt, s) {
      const bob = Math.sin(time * 2.4 + 1) * .12;
      body.position.y = 1.25 + bob - (s.attackAnim > 0 ? .08 : 0);
      body.rotation.x = s.attackAnim > 0 ? .2 : 0;
      body.rotation.z = Math.sin(time * 1.8) * .05 + (s.stun > 0 ? Math.sin(time * 32) * .2 : 0);
      staffPivot.rotation.x = -.07 + Math.sin(time * 1.6) * .05 + (s.attackAnim > 0 ? Math.sin((1 - s.attackAnim) * Math.PI) * .7 : 0) - (s.castAnim || 0) * .45;
      orb.rotation.y = time * 1.8; orb.rotation.x = time * 1.1;
      orbRing.rotation.z = time * 2.4;
      orbit.rotation.y = time * 1.5; orbit.rotation.x = Math.sin(time * 1.1) * .4;
      const pulse = .5 + .5 * Math.sin(time * 4);
      glowSprite.material.opacity = .24 + pulse * .12 + (s.attackAnim > 0 ? .2 : 0);
      fire.emissiveIntensity = 2.5 + pulse * .6 + (s.attackAnim > 0 ? 1.8 : 0);
      visual.scale.setScalar(s.hitFlash > 0 ? 1 + Math.sin(s.hitFlash * 60) * .05 : 1);
      ring.material.opacity = .42 + pulse * .15;
    }
    return { root, visual, bar, parts: { body, staffPivot, orb, glowSprite }, animate };
  }

  // Crimson Reaver: horned armored bruiser with a colossal hammer.
  body.position.y = 1.3;
  const armor = std(0x56212b, { metalness: .55, roughness: .42, flatShading: true });
  const plate = std(0x2d3038, { metalness: .7, roughness: .34, flatShading: true });
  const bone = std(0xdbb98e, { roughness: .55, metalness: .1, flatShading: true });
  const iron = std(0x8b9ba0, { metalness: .85, roughness: .3, flatShading: true });
  const ember = std(0xffb35e, { emissive: 0xff5b2e, emissiveIntensity: 2.7, roughness: .25 });
  add(body,
    pos(scl(mesh(new THREE.SphereGeometry(.58, 10, 8), armor), 1.12, 1.05, .92), 0, .12, 0),
    pos(mesh(new THREE.CylinderGeometry(.3, .36, .34, 6), plate), 0, .62, 0),
    pos(scl(mesh(new THREE.OctahedronGeometry(.22, 0), ember), 1, 1.2, .5), 0, .2, .5),
    pos(mesh(new THREE.TorusGeometry(.52, .06, 6, 18), plate), 0, -.26, 0).rotateX(Math.PI / 2),
    pos(mesh(new THREE.SphereGeometry(.29, 12, 8), plate), 0, .92, .05),
  );
  for (const sx of [-1, 1]) {
    add(body, pos(scl(mesh(new THREE.SphereGeometry(.35, 10, 8), plate), 1.15, .82, 1.05), sx * .68, .56, 0));
    add(body, pos(rot(mesh(new THREE.ConeGeometry(.1, .62, 5), bone), -.15, 0, sx * -.55), sx * .3, 1.2, .02));
    add(body, pos(rot(mesh(new THREE.ConeGeometry(.13, .48, 4), bone), 0, 0, sx * .62), sx * .88, .86, 0));
    add(body, pos(mesh(new THREE.SphereGeometry(.06, 8, 6), ember, false), sx * .11, .96, .31));
    add(body, pos(rot(mesh(new THREE.CylinderGeometry(.17, .2, .78, 6), plate), 0, 0, sx * .1), sx * .27, -.78, .1));
    add(body, pos(mesh(new THREE.SphereGeometry(.25, 8, 6), armor), sx * .28, -1.17, .2));
  }
  // Left arm and fist.
  add(body, pos(mesh(new THREE.SphereGeometry(.24, 8, 6), plate), -.74, .12, .22));
  add(body, pos(scl(mesh(new THREE.SphereGeometry(.3, 8, 6), armor), 1, 1, 1), -.8, -.2, .42));

  const weaponPivot = new THREE.Group(); weaponPivot.position.set(.7, .38, .12); body.add(weaponPivot);
  add(weaponPivot,
    rot(mesh(new THREE.CylinderGeometry(.06, .075, 1.9, 6), bone), Math.PI / 2, 0, 0).translateZ(.68),
    pos(mesh(new THREE.BoxGeometry(1.05, .46, .42), iron), 0, .02, 1.62),
    pos(mesh(new THREE.BoxGeometry(.2, .5, .46), ember), 0, .02, 1.62),
    pos(mesh(new THREE.TorusGeometry(.25, .05, 6, 16), ember), 0, 0, .3).rotateY(Math.PI / 2),
  );
  const hammerGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff7a47, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false }));
  hammerGlow.scale.set(2.3, 2.3, 1); hammerGlow.position.set(0, .02, 1.62); weaponPivot.add(hammerGlow);
  const bar = createBar(P.css, 3.1); bar.sprite.position.y = 3.5; root.add(bar.sprite);

  function animate(time, dt, s) {
    const walk = s.moving ? 1 : 0, p = 1 - (s.attackAnim || 0);
    body.position.y = 1.3 + Math.sin(time * 2 + 1) * .035 + Math.abs(Math.sin(time * 8.5)) * .06 * walk - (s.attackAnim > 0 ? .1 : 0);
    body.rotation.z = Math.sin(time * 8.5) * .05 * walk + (s.stun > 0 ? Math.sin(time * 30) * .16 : 0);
    body.rotation.x = (s.attackAnim > 0 ? Math.sin(p * Math.PI) * .2 : 0) + walk * .06;
    body.rotation.y = s.attackAnim > 0 ? Math.sin(p * Math.PI) * .35 : Math.sin(time * 1.2) * .05;
    let ry = .34, rx = -.1;
    if (s.attackAnim > 0) { ry = .25 + Math.cos(p * Math.PI) * 1.25; rx = -.16 - Math.sin(p * Math.PI) * .5; }
    weaponPivot.rotation.set(rx, ry, Math.sin(p * Math.PI) * .28);
    const pulse = .5 + .5 * Math.sin(time * 3.4);
    ember.emissiveIntensity = 2.4 + pulse * .7 + (s.attackAnim > 0 ? 2 : 0);
    hammerGlow.material.opacity = .3 + pulse * .12 + (s.attackAnim > 0 ? .35 : 0);
    hammerGlow.scale.setScalar(2.1 + pulse * .3 + (s.attackAnim > 0 ? .8 : 0));
    glowSprite.material.opacity = .24 + pulse * .1;
    ring.material.opacity = .42 + pulse * .15;
    visual.scale.setScalar(s.hitFlash > 0 ? 1 + Math.sin(s.hitFlash * 60) * .04 : 1);
  }
  return { root, visual, bar, parts: { body, weaponPivot, hammerGlow, glowSprite }, animate };
}

/* ───────────── pooled additive sprites ───────────── */
export function createSparkPool(stage, map, count, renderOrder = 30) {
  const scene = stage.scene, items = [], free = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
    const sprite = new THREE.Sprite(mat); sprite.visible = false; sprite.renderOrder = renderOrder; scene.add(sprite);
    const p = { sprite, mat, on: false, life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: .3, end: 0, opacity: 1, grav: 0, drag: 0, spin: 0, rot: 0 };
    items.push(p); free.push(p);
  }
  return {
    items,
    spawn(o) {
      const p = free.pop(); if (!p) return null;
      p.on = true; p.life = p.max = o.life || .5; p.x = o.x; p.y = o.y; p.z = o.z;
      p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.size = o.size || .3; p.end = o.endSize !== undefined ? o.endSize : 0;
      p.opacity = o.opacity !== undefined ? o.opacity : 1; p.grav = o.gravity || 0; p.drag = o.drag || 0; p.spin = o.spin || 0; p.rot = o.rotation || Math.random() * TAU;
      p.mat.color.set(o.color !== undefined ? o.color : 0xffffff);
      p.sprite.visible = true; p.sprite.position.set(p.x, p.y, p.z); p.sprite.scale.set(p.size, p.size, 1);
      p.mat.rotation = p.rot; p.mat.opacity = p.opacity;
      return p;
    },
    burst(x, y, z, color, n, opts = {}) {
      const sp = opts.speed !== undefined ? opts.speed : 3.2, life = opts.life || .55, size = opts.size || .35, up = opts.up !== undefined ? opts.up : 1.8;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * sp;
        this.spawn({
          x: x + (Math.random() - .5) * (opts.jitter || .3), y: y + (Math.random() - .5) * .3, z: z + (Math.random() - .5) * (opts.jitter || .3),
          vx: Math.cos(a) * r + (opts.vx || 0), vy: up * (.35 + Math.random() * .9) + (opts.vy || 0), vz: Math.sin(a) * r + (opts.vz || 0),
          life: life * (.65 + Math.random() * .7), size: size * (.65 + Math.random() * .7), endSize: opts.endSize !== undefined ? opts.endSize : 0,
          color: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color,
          gravity: opts.gravity !== undefined ? opts.gravity : -4.2, drag: opts.drag !== undefined ? opts.drag : 2.2, opacity: opts.opacity !== undefined ? opts.opacity : 1,
        });
      }
    },
    update(dt) {
      for (const p of items) {
        if (!p.on) continue;
        p.life -= dt;
        if (p.life <= 0) { p.on = false; p.sprite.visible = false; free.push(p); continue; }
        const k = p.life / p.max;
        p.vy += p.grav * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vz *= d; p.vy *= (p.grav ? 1 : d);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const sc = p.end + (p.size - p.end) * k;
        p.sprite.position.set(p.x, p.y, p.z); p.sprite.scale.set(sc, sc, 1);
        p.mat.rotation += p.spin * dt; p.mat.opacity = p.opacity * Math.min(1, k * 1.8);
      }
    },
  };
}
