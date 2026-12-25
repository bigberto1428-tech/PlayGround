import * as THREE from '../vendor/three.module.min.js';

export { THREE };
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function riverZ(x) {
  return Math.sin(x * 0.16) * 0.9 + Math.sin(x * 0.33) * 0.3;
}

/* ───────────────────────── procedural sprite/texture art ───────────────────────── */
function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
function finishTex(canvas, renderer, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.needsUpdate = true;
  return t;
}

export function createTextures(renderer) {
  const T = {};
  // Soft radial glow / spark atlas used for additive particles.
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.16, 'rgba(255,255,255,.95)');
    g.addColorStop(.42, 'rgba(255,255,255,.38)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    T.glow = finishTex(c, renderer, { srgb: false });
  }
  // Four-point star sparkle.
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    x.translate(64, 64);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 === 0 ? 60 : 10;
      x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    x.closePath(); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 7, 0, TAU); x.fill();
    T.star = finishTex(c, renderer, { srgb: false });
  }
  // Ground ring.
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.translate(128, 128); x.strokeStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 18;
    x.lineWidth = 10; x.beginPath(); x.arc(0, 0, 104, 0, TAU); x.stroke();
    x.lineWidth = 3; x.globalAlpha = .55; x.beginPath(); x.arc(0, 0, 84, 0, TAU); x.stroke();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; x.beginPath(); x.moveTo(Math.cos(a) * 92, Math.sin(a) * 92); x.lineTo(Math.cos(a) * 102, Math.sin(a) * 102); x.stroke(); }
    T.ring = finishTex(c, renderer, { srgb: false });
  }
  // Crescent wave, bulging toward +x in screen space.
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.translate(60, 128); x.lineCap = 'round'; x.strokeStyle = '#fff'; x.shadowColor = '#fff';
    const passes = [[40, .22, 34], [25, .55, 26], [12, 1, 14], [4, 1, 4]];
    for (const [lw, a, blur] of passes) {
      x.globalAlpha = a; x.lineWidth = lw; x.shadowBlur = blur; x.beginPath(); x.arc(0, 0, 98, -0.86, 0.86); x.stroke();
    }
    T.crescent = finishTex(c, renderer, { srgb: false });
  }
  // Arc slash for the basic sword swing.
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.translate(76, 128); x.lineCap = 'round'; x.strokeStyle = '#fff'; x.shadowColor = '#fff';
    const passes = [[36, .18, 28], [20, .5, 18], [9, 1, 10], [3, 1, 3]];
    for (const [lw, a, blur] of passes) {
      x.globalAlpha = a; x.lineWidth = lw; x.shadowBlur = blur; x.beginPath(); x.arc(0, 0, 94, -0.92, 0.92); x.stroke();
    }
    x.globalAlpha = 1; x.lineWidth = 3; x.shadowBlur = 8;
    for (let i = 0; i < 7; i++) {
      const a = -0.8 + i * 0.265, r = 108 + (i % 3) * 10;
      x.beginPath(); x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a) * (r + 15), Math.sin(a) * (r + 15)); x.stroke();
    }
    T.slash = finishTex(c, renderer, { srgb: false });
  }
  // Rune circle used for starfall marks, base pads and core wards.
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.translate(128, 128); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.shadowColor = '#fff';
    x.shadowBlur = 10; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 108, 0, TAU); x.stroke();
    x.lineWidth = 2.5; x.beginPath(); x.arc(0, 0, 93, 0, TAU); x.stroke();
    x.setLineDash([7, 9]); x.beginPath(); x.arc(0, 0, 79, 0, TAU); x.stroke(); x.setLineDash([]);
    for (let ring = 0; ring < 2; ring++) {
      x.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6 - Math.PI / 2 + ring * Math.PI / 6, r = ring ? 72 : 62;
        x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      x.closePath(); x.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12 + .13; x.save(); x.rotate(a); x.beginPath();
      x.moveTo(97, 0); x.lineTo(106, -5); x.lineTo(106, 5); x.closePath(); x.fill(); x.restore();
    }
    x.beginPath(); x.arc(0, 0, 13, 0, TAU); x.fill();
    T.rune = finishTex(c, renderer, { srgb: false });
  }
  // Spiral vortex for Event Horizon.
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.translate(128, 128); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      x.save(); x.rotate(arm * TAU / 5);
      for (let i = 0; i < 22; i++) {
        const t = i / 22, a = t * 4.4, r = 9 + t * 108;
        x.globalAlpha = (1 - t) * .75 + .15; x.lineWidth = 9 * (1 - t) + 1.5; x.shadowBlur = 12;
        x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, x.lineWidth * .5, 0, TAU); x.fill();
      }
      x.restore();
    }
    x.globalAlpha = 1;
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 80);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.4, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 80, 0, TAU); x.fill();
    T.vortex = finishTex(c, renderer, { srgb: false });
  }
  // Mottled living-jungle ground.
  {
    const c = makeCanvas(512, 512), x = c.getContext('2d'), R = mulberry32(77);
    x.fillStyle = '#15352b'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 190; i++) {
      const px = R() * 512, py = R() * 512, r = 14 + R() * 58;
      const palette = ['#1a4334', '#113127', '#20493a', '#193d37', '#24503d', '#0f2c26'];
      x.globalAlpha = .2 + R() * .3; x.fillStyle = palette[(R() * palette.length) | 0];
      x.beginPath(); x.ellipse(px, py, r, r * (.5 + R() * .5), R() * TAU, 0, TAU); x.fill();
    }
    x.globalAlpha = .28;
    for (let i = 0; i < 1300; i++) {
      const gx = R() * 512, gy = R() * 512, l = 3 + R() * 7;
      x.strokeStyle = R() > .5 ? '#3d7c5e' : '#0c2822'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (R() - .5) * 4, gy - l); x.stroke();
    }
    x.globalAlpha = 1;
    const t = finishTex(c, renderer); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(13, 13); T.ground = t;
  }
  // Worn ancient paving stones for the lanes.
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d'), R = mulberry32(19);
    x.fillStyle = '#4f625d'; x.fillRect(0, 0, 256, 256);
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const y = r * 64; let px = (r % 2) * -36;
      while (px < 256) {
        const w = 62 + R() * 42;
        x.fillStyle = `hsl(${165 + R() * 18},${12 + R() * 9}%,${31 + R() * 11}%)`;
        x.fillRect(px + 2, y + 2, w - 4, 60);
        x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(px + 5, y + 5, w - 10, 4);
        x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(px + 5, y + 54, w - 10, 4);
        if (R() > .55) {
          x.strokeStyle = 'rgba(7,20,20,.38)'; x.lineWidth = 1.3; x.beginPath();
          let cx = px + 10 + R() * (w - 20), cy = y + 10 + R() * 35; x.moveTo(cx, cy);
          for (let s = 0; s < 3; s++) { cx += (R() - .5) * 26; cy += R() * 12; x.lineTo(cx, cy); }
          x.stroke();
        }
        if (R() > .75) {
          x.fillStyle = 'rgba(63,130,95,.32)'; x.beginPath(); x.ellipse(px + R() * w, y + 54, 10 + R() * 13, 4, 0, 0, TAU); x.fill();
        }
        px += w;
      }
    }
    x.strokeStyle = 'rgba(7,17,18,.55)'; x.lineWidth = 3;
    for (let r = 0; r <= rows; r++) { x.beginPath(); x.moveTo(0, r * 64); x.lineTo(256, r * 64); x.stroke(); }
    x.fillStyle = 'rgba(205,175,105,.2)'; x.fillRect(0, 0, 10, 256); x.fillRect(246, 0, 10, 256);
    const t = finishTex(c, renderer); t.wrapS = t.wrapT = THREE.RepeatWrapping; T.lane = t;
  }
  // Bridge planks.
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d'), R = mulberry32(4);
    x.fillStyle = '#5f5144'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = `hsl(${28 + R() * 10},${23 + R() * 10}%,${31 + R() * 10}%)`; x.fillRect(0, i * 16 + 1, 128, 14);
      x.fillStyle = 'rgba(15,10,6,.45)'; x.fillRect(0, i * 16 + 14, 128, 2);
      for (let k = 0; k < 5; k++) { x.fillStyle = 'rgba(25,15,8,.22)'; x.fillRect(R() * 128, i * 16 + 2 + R() * 9, 10 + R() * 24, 1.3); }
    }
    const t = finishTex(c, renderer); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2.4); T.wood = t;
  }
  return T;
}

/* ───────────────────────── stage, lighting, camera ───────────────────────── */
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#06151b');
  scene.fog = new THREE.Fog('#06151b', 34, 80);
  const camera = new THREE.PerspectiveCamera(41, 1, 0.1, 150);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0x9bdcf2, 0x14332a, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d4, 2.55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -18; sun.shadow.camera.right = 18; sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 62;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035;
  scene.add(sun); scene.add(sun.target);
  const rim = new THREE.DirectionalLight(0x4cc9ff, .55); rim.position.set(-10, 8, -14); scene.add(rim);

  const textures = createTextures(renderer);
  const stage = {
    canvas, renderer, scene, camera, sun, hemi, textures,
    width: innerWidth, height: innerHeight, viewScale: 1,
    camX: 0, camZ: 19, camInit: false, shakeX: 0, shakeY: 0,
    world: null, frame: 0,
  };
  stage.resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    stage.width = w; stage.height = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // Portrait phones pull the camera back so the lane and threats stay readable.
    stage.viewScale = aspect >= 1.25 ? 1 : clamp(1.08 / aspect, 1, 1.92);
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 43 : 41;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', stage.resize);
  stage.resize();

  stage.updateCamera = (targetX, targetZ, dt, shake = 0, snap = false) => {
    const k = snap || !stage.camInit ? 1 : 1 - Math.exp(-dt * 5.2);
    stage.camInit = true;
    stage.camX = lerp(stage.camX, targetX, k); stage.camZ = lerp(stage.camZ, targetZ, k);
    const s = stage.viewScale;
    const sx = (Math.random() - .5) * shake * 1.5, sy = (Math.random() - .5) * shake * 1.1;
    stage.shakeX = sx; stage.shakeY = sy;
    const px = stage.camX + sx, pz = stage.camZ + sy;
    camera.position.set(px, 25.5 * s, pz + 22.5 * s);
    camera.lookAt(px, 0.6, pz - 2.3 * s);
    sun.position.set(px + 10, 23, pz + 12);
    sun.target.position.set(px, 0, pz);
    sun.target.updateMatrixWorld();
    stage.camLeft = stage.camX - 23 * s; stage.camRight = stage.camX + 23 * s;
    stage.camTop = stage.camZ - 20 * s; stage.camBottom = stage.camZ + 18 * s;
  };
  stage.project = (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x * .5 + .5) * stage.width, y: (-v.y * .5 + .5) * stage.height, visible: v.z < 1 };
  };
  return stage;
}

/* ───────────────────────── world geometry ───────────────────────── */
function ribbonGeometry(points, width, segments = 90, vScale = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p.x, 0, p.z)), false, 'catmullrom', 0.28);
  const pos = [], uv = [], idx = [];
  let traveled = 0, prev = null;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, p = curve.getPoint(t), tang = curve.getTangent(t);
    const nx = -tang.z, nz = tang.x, nl = Math.hypot(nx, nz) || 1;
    const hw = (typeof width === 'function' ? width(t) : width) * .5;
    if (prev) traveled += p.distanceTo(prev); prev = p.clone();
    pos.push(p.x + nx / nl * hw, 0, p.z + nz / nl * hw, p.x - nx / nl * hw, 0, p.z - nz / nl * hw);
    uv.push(0, traveled / vScale, 1, traveled / vScale);
    if (i < segments) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildWorld(stage, cfg) {
  const { scene, textures: T } = stage;
  const root = new THREE.Group(); scene.add(root);
  const rand = mulberry32(20261);

  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshStandardMaterial({ map: T.ground, roughness: .95, metalness: .02, color: 0xb7c9b8 })
  );
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; root.add(ground);

  // River ribbon with animated shader.
  const riverPts = [];
  for (let x = -42; x <= 42; x += 1.5) riverPts.push({ x, z: riverZ(x) });
  const riverMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 uv=vUv; float t=uTime;
        float flow=sin(uv.y*4.6 - t*1.7 + sin(uv.x*6.283)*1.7);
        float ripple=sin(uv.x*26.0 + t*1.2 + uv.y*6.0);
        float fine=sin(uv.y*13.0 - t*3.1 + uv.x*10.0);
        float shimmer=smoothstep(0.48,0.96, flow*0.5+0.5 + ripple*0.11 + fine*0.06);
        vec3 deep=vec3(0.015,0.115,0.205);
        vec3 mid=vec3(0.035,0.37,0.47);
        vec3 bright=vec3(0.40,0.96,0.97);
        vec3 col=mix(deep,mid,0.52+0.30*flow);
        col=mix(col,bright,shimmer*0.62);
        float bank=smoothstep(0.0,0.13,uv.x)*smoothstep(1.0,0.87,uv.x);
        col+=vec3(0.06,0.26,0.27)*(1.0-bank);
        float glint=pow(max(0.0,sin(uv.x*70.0+t*2.0)*sin(uv.y*13.0-t*2.7)),8.0);
        col+=vec3(0.55,0.95,1.0)*glint*0.35;
        gl_FragColor=vec4(col,0.965);
      }`
  });
  const river = new THREE.Mesh(ribbonGeometry(riverPts, 5.8, 110, 4), riverMat);
  river.position.y = 0.025; river.renderOrder = 1; root.add(river);

  // Stone lanes.
  const laneMat = new THREE.MeshStandardMaterial({ map: T.lane, roughness: .82, metalness: .08, side: THREE.DoubleSide, color: 0xc9d6cd });
  for (const pts of cfg.visualLanes) {
    const m = new THREE.Mesh(ribbonGeometry(pts, 4.7, 80, 5.2), laneMat);
    m.position.y = 0.065; m.receiveShadow = true; m.renderOrder = 2; root.add(m);
  }

  // Bridges where the three lanes cross the river.
  const bridgeMat = new THREE.MeshStandardMaterial({ map: T.wood, roughness: .85, metalness: .05, color: 0xc9b49c });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x3b5870, roughness: .55, metalness: .5, emissive: 0x1b6675, emissiveIntensity: .7 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x9ff6ff, emissive: 0x55e6ff, emissiveIntensity: 2.4, roughness: .3 });
  const bridgeXs = [0, -14, 14];
  for (const bx of bridgeXs) {
    const g = new THREE.Group(); const bz = riverZ(bx); g.position.set(bx, 0, bz);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.15, .26, 7.4), bridgeMat); deck.position.y = .19; deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
    for (const sx of [-2.48, 2.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.13, .14, 7.4), railMat); rail.position.set(sx, .82, 0); g.add(rail);
      for (const sz of [-3.3, -1.1, 1.1, 3.3]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(.18, 1.0, .18), railMat); post.position.set(sx, .62, sz); g.add(post);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(.14, 0), lampMat); cap.position.set(sx, 1.24, sz); g.add(cap);
      }
    }
    root.add(g);
  }

  // Forest: instanced trunks and two foliage layers around the arena and in jungle pockets.
  const clearPoint = (x, z, margin) => {
    if (Math.abs(z - riverZ(x)) < 4.3 + margin * .7) return false;
    for (const pts of cfg.visualLanes) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b.x - a.x, dz = b.z - a.z;
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if (Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) < 2.9 + margin) return false;
      }
    }
    for (const t of cfg.towerDefs) if (Math.hypot(x - t.x, z - t.z) < 3.2 + margin) return false;
    for (const c of cfg.coreDefs) if (Math.hypot(x - c.x, z - c.z) < 6.2 + margin) return false;
    return true;
  };
  const treePos = [];
  for (let i = 0; i < 190; i++) {
    const a = rand() * TAU, r = 29.5 + rand() * 12;
    treePos.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: .85 + rand() * .75 });
  }
  let tries = 0;
  while (treePos.length < 222 && tries++ < 800) {
    const x = -27 + rand() * 54, z = -27 + rand() * 54;
    if (clearPoint(x, z, 1.5)) treePos.push({ x, z, s: .65 + rand() * .5 });
  }
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: .95, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true, vertexColors: false });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.24, .4, 2.5, 6), trunkMat, treePos.length);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.25, 0), leafMat, treePos.length * 2);
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  const leafPalette = [0x1b5a45, 0x246b53, 0x184a3f, 0x2b7359, 0x1f5f58];
  treePos.forEach((p, i) => {
    const s = p.s;
    dummy.position.set(p.x, 1.25 * s, p.z); dummy.rotation.set(0, rand() * TAU, 0); dummy.scale.set(s, s, s); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 3.0 * s, p.z); dummy.rotation.set(rand(), rand() * TAU, rand() * .4); dummy.scale.set(1.55 * s, 1.55 * s, 1.55 * s); dummy.updateMatrix(); leaves.setMatrixAt(i * 2, dummy.matrix);
    leaves.setColorAt(i * 2, col.setHex(leafPalette[i % leafPalette.length]));
    dummy.position.set(p.x + (rand() - .5) * .7 * s, 4.1 * s, p.z + (rand() - .5) * .7 * s); dummy.rotation.set(rand(), rand() * TAU, 0); dummy.scale.set(1.05 * s, 1.15 * s, 1.05 * s); dummy.updateMatrix(); leaves.setMatrixAt(i * 2 + 1, dummy.matrix);
    leaves.setColorAt(i * 2 + 1, col.setHex(leafPalette[(i + 2) % leafPalette.length]));
  });
  trunks.castShadow = true; trunks.receiveShadow = true; leaves.castShadow = true; leaves.receiveShadow = true;
  trunks.instanceMatrix.needsUpdate = true; leaves.instanceMatrix.needsUpdate = true; if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  root.add(trunks, leaves);

  // Small ferns and bushes inside the jungle.
  const bushPos = [];
  tries = 0;
  while (bushPos.length < 90 && tries++ < 900) {
    const x = -27 + rand() * 54, z = -27 + rand() * 54;
    if (clearPoint(x, z, -.2)) bushPos.push({ x, z, s: .5 + rand() * .9 });
  }
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.75, 0), new THREE.MeshStandardMaterial({ color: 0x27775a, roughness: .9, flatShading: true }), bushPos.length);
  bushPos.forEach((p, i) => {
    dummy.position.set(p.x, .35 * p.s, p.z); dummy.rotation.set(rand() * .5, rand() * TAU, 0); dummy.scale.set(p.s * 1.4, p.s * .8, p.s * 1.2); dummy.updateMatrix(); bushes.setMatrixAt(i, dummy.matrix);
    bushes.setColorAt(i, col.setHex(i % 3 === 0 ? 0x318366 : i % 3 === 1 ? 0x1d6552 : 0x2a705c));
  });
  bushes.castShadow = true; bushes.receiveShadow = true; root.add(bushes);

  // Rocks.
  const rockPos = [];
  tries = 0;
  while (rockPos.length < 46 && tries++ < 600) {
    const x = -27.5 + rand() * 55, z = -27.5 + rand() * 55;
    if (clearPoint(x, z, 0)) rockPos.push({ x, z, s: .45 + rand() * 1.0 });
  }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.8, 0), new THREE.MeshStandardMaterial({ color: 0x4c6265, roughness: .92, flatShading: true }), rockPos.length);
  rockPos.forEach((p, i) => {
    dummy.position.set(p.x, .25 * p.s, p.z); dummy.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU); dummy.scale.set(p.s * 1.2, p.s * .75, p.s); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    rocks.setColorAt(i, col.setHex(i % 2 ? 0x52696b : 0x3e5659));
  });
  rocks.castShadow = true; rocks.receiveShadow = true; root.add(rocks);

  // Glowing crystal outcrops in both jungles.
  const crystals = [];
  const crystalSpots = [
    [10.5, 8, 'blue'], [-9, 15, 'blue'], [22, 4, 'blue'], [-21, 6, 'blue'],
    [9.5, -13, 'red'], [-11, -16, 'red'], [21, -5, 'red'], [-22, -4, 'red'],
    [3.8, 15.5, 'blue'], [-3.8, -15.5, 'red'],
  ];
  for (const [cx, cz, team] of crystalSpots) {
    const color = team === 'blue' ? 0x4de6ff : 0xff6b56;
    const g = new THREE.Group(); g.position.set(cx, 0, cz);
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), new THREE.MeshStandardMaterial({ color: 0x34464a, roughness: .9, flatShading: true }));
    base.scale.set(1.25, .55, 1.05); base.position.y = .1; base.rotation.y = rand() * 3; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, roughness: .22, metalness: .28, flatShading: true });
    for (let k = 0; k < 4; k++) {
      const h = .85 + rand() * 1.25, shard = new THREE.Mesh(new THREE.OctahedronGeometry(.26 + rand() * .1, 0), mat);
      shard.scale.set(1, h * 2.4, 1); shard.position.set((rand() - .5) * 1.4, .4 + h * .55, (rand() - .5) * 1.1);
      shard.rotation.set((rand() - .5) * .55, rand() * TAU, (rand() - .5) * .6); shard.castShadow = true; g.add(shard);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color, transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(4.6, 3.6, 1); halo.position.y = 1.5; g.add(halo);
    root.add(g); crystals.push({ group: g, mat, halo, phase: rand() * TAU, baseIntensity: 1.5 });
  }

  // Fireflies / drifting motes.
  const moteCount = 150;
  const mPos = new Float32Array(moteCount * 3), mCol = new Float32Array(moteCount * 3), mBase = new Float32Array(moteCount * 3), mPhase = new Float32Array(moteCount);
  const moteColors = [new THREE.Color(0x62f3ff), new THREE.Color(0xffd36e), new THREE.Color(0xb18cff), new THREE.Color(0x74ffcb), new THREE.Color(0xff8b8b)];
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * TAU, r = 7 + rand() * 29;
    mBase[i * 3] = Math.cos(a) * r; mBase[i * 3 + 1] = 1.0 + rand() * 6.5; mBase[i * 3 + 2] = Math.sin(a) * r;
    mPos.set(mBase.subarray(i * 3, i * 3 + 3), i * 3);
    const c = moteColors[(rand() * moteColors.length) | 0]; mCol[i * 3] = c.r; mCol[i * 3 + 1] = c.g; mCol[i * 3 + 2] = c.b;
    mPhase[i] = rand() * TAU;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3)); moteGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: T.glow, size: .34, vertexColors: true, transparent: true, opacity: .82, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  root.add(motes);

  const world = { root, riverMat, crystals, motes, moteBase: mBase, moteGeo, motePhase: mPhase, clearPoint };
  stage.world = world;
  return world;
}

export function updateWorld(stage, time, dt) {
  const w = stage.world; if (!w) return;
  w.riverMat.uniforms.uTime.value = time;
  for (const fx of w.crystals) {
    const pulse = .5 + .5 * Math.sin(time * 1.6 + fx.phase);
    fx.mat.emissiveIntensity = fx.baseIntensity + pulse * .9;
    fx.halo.material.opacity = .28 + pulse * .28;
    fx.halo.scale.setScalar(4.2 + pulse * .9); fx.halo.scale.y = 3.3 + pulse * .5;
  }
  const pos = w.moteGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ph = w.motePhase[i];
    pos.setXYZ(i, w.moteBase[i * 3] + Math.sin(time * .35 + ph) * 1.1, w.moteBase[i * 3 + 1] + Math.sin(time * .9 + ph * 2) * .65, w.moteBase[i * 3 + 2] + Math.cos(time * .3 + ph) * 1.1);
  }
  pos.needsUpdate = true;
}
