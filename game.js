import * as THREE from 'three';

(() => {
  'use strict';
  const SAVE_KEY = 'last-light-save-v1';
  const GOALS = { ore: 100, crystal: 30, fuel: 50 };
  const upgrades = [
    { id: 'drill', name: 'Reinforced drill bit', icon: '⌁', desc: 'More ore from every manual strike.', base: { ore: 8 }, max: 10, effect: '+1 ore / strike' },
    { id: 'scrapDrone', name: 'Scrap-harvest drone', icon: '⌘', desc: 'A little worker, picking through the wreck.', base: { ore: 18 }, max: 8, effect: '+0.35 ore / sec' },
    { id: 'condenser', name: 'Ion condenser', icon: '✧', desc: 'Draws crystals out of the mineral haze.', base: { ore: 28 }, max: 8, effect: '+0.20 crystals / sec' },
    { id: 'still', name: 'Volatile-fuel still', icon: '◉', desc: 'Turns the planet’s fumes into launch fuel.', base: { ore: 35, crystal: 5 }, max: 8, effect: '+0.30 fuel / sec' },
    { id: 'salvageRig', name: 'Wreckage salvage rig', icon: '⟐', desc: 'Automates a steady stream of useful scrap.', base: { ore: 42, crystal: 4 }, max: 8, effect: '+0.75 ore / sec' },
    { id: 'deepCore', name: 'Deep-core sampler', icon: '⟁', desc: 'Reaches the rich seams far below.', base: { ore: 55, crystal: 10 }, max: 8, effect: '+0.45 crystals / sec' }
  ];
  const freshState = () => ({ ore: 0, crystal: 0, fuel: 0, hull: 0, core: 0, loadedFuel: 0, upgrades: {}, launched: false, played: 0, lastSaved: Date.now() });
  let state = freshState();
  let soundOn = false;
  let audioContext;
  let toastTimer;
  let lastFrame = performance.now();
  let elapsed = 0;
  const $ = id => document.getElementById(id);
  const fmt = value => {
    const rounded = Math.floor(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };
  const level = id => state.upgrades[id] || 0;
  const costFor = upgrade => Object.fromEntries(Object.entries(upgrade.base).map(([key, value]) => [key, Math.floor(value * Math.pow(1.52, level(upgrade.id)))]));
  const rates = () => ({
    ore: level('scrapDrone') * .35 + level('salvageRig') * .75,
    crystal: level('condenser') * .2 + level('deepCore') * .45,
    fuel: level('still') * .3
  });
  function loadGame() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (saved && typeof saved === 'object') {
        state = { ...freshState(), ...saved, upgrades: { ...(saved.upgrades || {}) } };
        for (const upgrade of upgrades) state.upgrades[upgrade.id] = Math.min(upgrade.max, Math.max(0, Number(state.upgrades[upgrade.id]) || 0));
        const offline = Math.min(8 * 60 * 60, Math.max(0, (Date.now() - (Number(saved.lastSaved) || Date.now())) / 1000));
        const production = rates();
        state.ore += production.ore * offline;
        state.crystal += production.crystal * offline;
        state.fuel += production.fuel * offline;
        if (offline > 30 && (production.ore + production.crystal + production.fuel) > 0) {
          setTimeout(() => showToast(`WELCOME BACK · +${fmt(production.ore * offline)} ORE`, 3000), 350);
        }
      }
    } catch (_) { state = freshState(); }
  }
  function saveGame() {
    state.lastSaved = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) { /* storage may be disabled */ }
  }
  function formatCost(cost) {
    const icons = { ore: '◈', crystal: '✧', fuel: '◉' };
    return Object.entries(cost).map(([key, amount]) => `${icons[key]} ${amount}`).join('  ');
  }
  function canAfford(cost) { return Object.entries(cost).every(([key, amount]) => state[key] >= amount); }
  function renderUpgrades() {
    const list = $('upgrade-list');
    list.innerHTML = '';
    upgrades.forEach(upgrade => {
      const current = level(upgrade.id);
      const cost = costFor(upgrade);
      const maxed = current >= upgrade.max;
      const affordable = !maxed && canAfford(cost);
      const row = document.createElement('article');
      row.className = `upgrade-row${affordable ? ' affordable' : ''}${maxed ? ' maxed' : ''}`;
      row.innerHTML = `<span class="upgrade-symbol">${upgrade.icon}</span><div class="upgrade-copy"><h4>${upgrade.name}</h4><p>${upgrade.desc}</p></div><span class="upgrade-level">LVL <b>${String(current).padStart(2, '0')}</b> · ${upgrade.effect}</span><button class="buy-button" type="button" data-upgrade="${upgrade.id}" ${!affordable ? 'disabled' : ''}>${maxed ? 'MAXED' : `${formatCost(cost)} <span>↗</span>`}</button>`;
      list.appendChild(row);
    });
    list.querySelectorAll('[data-upgrade]').forEach(button => button.addEventListener('click', () => buyUpgrade(button.dataset.upgrade)));
  }
  function render() {
    const production = rates();
    $('ore-count').textContent = fmt(state.ore);
    $('crystal-count').textContent = fmt(state.crystal);
    $('fuel-count').textContent = fmt(state.fuel);
    $('ore-rate').textContent = `+${fmt(production.ore)} / sec`;
    $('crystal-rate').textContent = `+${fmt(production.crystal)} / sec`;
    $('fuel-rate').textContent = `+${fmt(production.fuel)} / sec`;
    $('mine-amount').textContent = String(1 + level('drill'));
    $('integrity-count').textContent = state.hull;
    $('integrity-mini-fill').style.width = `${state.hull}%`;
    $('hull-label').textContent = `${state.hull}%`;
    $('hull-parts').textContent = `${state.hull} / 100`;
    $('hull-fill').style.width = `${state.hull}%`;
    $('check-hull-label').textContent = `${state.hull} / 100`;
    $('check-core-label').textContent = `${state.core} / 30`;
    $('check-fuel-label').textContent = `${state.loadedFuel} / 50`;
    const tasks = [
      ['repair-hull', state.hull >= 100, state.ore < 10],
      ['repair-core', state.core >= 30, state.crystal < 5],
      ['load-fuel', state.loadedFuel >= 50, state.fuel < 10]
    ];
    tasks.forEach(([id, done, poor]) => {
      const button = $(id);
      button.disabled = done || poor;
      button.title = done ? 'Requirement complete' : poor ? `Not enough ${id === 'repair-hull' ? 'ferro ore' : id === 'repair-core' ? 'ion crystals' : 'volatile fuel'}` : 'Commit materials to this objective';
    });
    [['check-hull', state.hull >= 100], ['check-core', state.core >= 30], ['check-fuel', state.loadedFuel >= 50]].forEach(([id, done]) => $(id).classList.toggle('complete', done));
    const ready = state.hull >= 100 && state.core >= 30 && state.loadedFuel >= 50;
    $('launch-button').disabled = !ready;
    $('launch-button').classList.toggle('ready', ready);
    $('launch-hint').textContent = ready ? 'ALL SYSTEMS NOMINAL · READY TO DEPART' : 'COMPLETE ALL SYSTEMS TO DEPART';
    $('ship-caption').textContent = ready ? 'WRECKAGE SIGNAL: STABLE' : state.hull > 0 ? 'WRECKAGE SIGNAL: RECOVERING' : 'WRECKAGE SIGNAL: WEAK';
    $('upgrade-count').textContent = `${String(1 + upgrades.filter(item => level(item.id) >= item.max).length).padStart(2, '0')} / 06`;
    renderUpgrades();
  }
  function buyUpgrade(id) {
    const upgrade = upgrades.find(item => item.id === id);
    if (!upgrade || level(id) >= upgrade.max) return;
    const cost = costFor(upgrade);
    if (!canAfford(cost)) return;
    Object.entries(cost).forEach(([key, amount]) => state[key] -= amount);
    state.upgrades[id] = level(id) + 1;
    playTone(390, .08);
    showToast(`${upgrade.name.toUpperCase()} · ONLINE`);
    saveGame(); render();
  }
  function mine() {
    const amount = 1 + level('drill');
    state.ore += amount;
    state.played++;
    playTone(230 + Math.random() * 90, .055);
    const button = $('mine-button');
    button.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-50%) scale(.83)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 220 });
    showToast(`+${amount} FERRO ORE`, 650);
    render();
  }
  function completeTask(kind) {
    const task = {
      hull: { key: 'ore', amount: 10, progress: 'hull', max: 100, name: 'HULL PLATING' },
      core: { key: 'crystal', amount: 5, progress: 'core', max: 30, name: 'JUMP CORE' },
      fuel: { key: 'fuel', amount: 10, progress: 'loadedFuel', max: 50, name: 'LAUNCH FUEL' }
    }[kind];
    if (!task || state[task.progress] >= task.max || state[task.key] < task.amount) return;
    state[task.key] -= task.amount;
    state[task.progress] = Math.min(task.max, state[task.progress] + task.amount);
    playTone(520, .12);
    showToast(`${task.name} · ${state[task.progress]} / ${task.max}`);
    saveGame(); render();
  }
  function showToast(message, duration = 1500) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
  }
  function playTone(frequency, duration) {
    if (!soundOn) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') audioContext.resume();
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(frequency, audioContext.currentTime);
      gain.gain.setValueAtTime(.035, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
      osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + duration);
    } catch (_) { /* audio unavailable */ }
  }
  function updateClock() {
    elapsed += 1;
    const total = 6 * 60 + 42 + Math.floor(state.played / 3) + Math.floor(elapsed / 3);
    const hour = Math.floor(total / 60) % 24;
    const minute = total % 60;
    const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    $('local-time').textContent = time;
    $('cycle-label').textContent = `SOL ${String(1 + Math.floor(total / 1440)).padStart(2, '0')} · ${time}`;
  }
  function frame(now) {
    const delta = Math.min(.25, (now - lastFrame) / 1000);
    lastFrame = now;
    const production = rates();
    if (delta > 0) {
      state.ore += production.ore * delta;
      state.crystal += production.crystal * delta;
      state.fuel += production.fuel * delta;
    }
    requestAnimationFrame(frame);
  }
  function initCanvas() {
    const canvas = $('planet-canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9bc2c7');
    scene.fog = new THREE.FogExp2('#8ca8a5', .018);
    const camera = new THREE.PerspectiveCamera(58, 1, .1, 180);
    camera.position.set(0, 2.1, 13);

    const hemi = new THREE.HemisphereLight('#d9f3ff', '#6d4838', 1.7);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#ffd0a1', 3.2);
    sun.position.set(-24, 34, 18); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -38; sun.shadow.camera.right = 38;
    sun.shadow.camera.top = 38; sun.shadow.camera.bottom = -38; sun.shadow.camera.far = 100;
    sun.shadow.bias = -.00015; scene.add(sun);

    function makeTexture(base, spots, size = 128) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, size, size);
      for (let i = 0; i < 900; i++) { const v = (i * 67) % size; x.globalAlpha = .08 + (i % 5) * .025; x.fillStyle = spots[i % spots.length]; x.fillRect((i * 47) % size, v, 1 + i % 3, 1 + i % 2); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(18, 18); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const groundTex = makeTexture('#80614e', ['#c49a67','#4c3b34','#a87855']);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 100, 64, 64), new THREE.MeshStandardMaterial({ map: groundTex, roughness: .92, metalness: .04 }));
    const pos = ground.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, Math.sin(x*.18)*.25 + Math.cos(y*.22)*.18); }
    ground.geometry.computeVertexNormals(); ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);

    const water = new THREE.Mesh(new THREE.CircleGeometry(18, 48), new THREE.MeshPhysicalMaterial({ color:'#3e9da5', roughness:.18, metalness:.08, transmission:.12, transparent:true, opacity:.82, clearcoat:1 }));
    water.rotation.x=-Math.PI/2; water.position.set(19, -.28, -18); water.receiveShadow=true; scene.add(water);

    const rockMat = new THREE.MeshStandardMaterial({ color:'#726053', roughness:.82 });
    for (let i=0;i<34;i++) { const x=((i*37)%89)-44, z=((i*61)%89)-44; if (Math.hypot(x-19,z+18)<12) continue; const r=.3+(i%5)*.18; const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(r,0),rockMat); rock.position.set(x,(r*.55)+.05,z); rock.scale.y=.55+(i%3)*.18; rock.rotation.set(i*.21,i*.37,0); rock.castShadow=true; rock.receiveShadow=true; scene.add(rock); }

    const nodes=[];
    function addNode(type,x,z) {
      const config={ore:{c:'#d89a58',g:'#ffad62',name:'FERRO VEIN',action:'MINE'},crystal:{c:'#82d9cb',g:'#78fff0',name:'ION CLUSTER',action:'HARVEST'},fuel:{c:'#6e82a4',g:'#86afff',name:'VOLATILE POCKET',action:'COLLECT'}}[type];
      const group=new THREE.Group(); group.position.set(x,0,z);
      const mat=new THREE.MeshStandardMaterial({color:config.c,emissive:config.g,emissiveIntensity:.65,roughness:.25,metalness:.35});
      for(let i=0;i<5;i++){const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.28+i*.035,0),mat); gem.position.set((i-2)*.23,.55+Math.abs(i-2)*.12,Math.sin(i)*.16); gem.rotation.z=i*.5; gem.castShadow=true; group.add(gem)}
      const beam=new THREE.PointLight(config.g,1.7,5); beam.position.y=1; group.add(beam); group.userData={type,name:config.name,action:config.action}; scene.add(group); nodes.push(group);
    }
    [[ 'ore',-5,4],['ore',8,-7],['crystal',-14,-9],['crystal',27,-4],['fuel',21,-20],['fuel',14,-25]].forEach(n=>addNode(...n));

    const wreck=new THREE.Group(); wreck.position.set(-18,0,5); wreck.rotation.y=.42;
    const hull=new THREE.Mesh(new THREE.CapsuleGeometry(1.5,4,6,10),new THREE.MeshStandardMaterial({color:'#4a5a58',metalness:.65,roughness:.42})); hull.rotation.z=Math.PI/2; hull.position.y=1.5; hull.castShadow=true; wreck.add(hull);
    const flame=new THREE.PointLight('#ff9d54',2.5,8); flame.position.set(-3,1.4,0); wreck.add(flame); scene.add(wreck);

    const keys={}; let yaw=0, pitch=-.08, nearest=null;
    const forward=new THREE.Vector3(), right=new THREE.Vector3();
    function interact() {
      if(!nearest)return;
      if(nearest.userData.type==='ore')mine();
      if(nearest.userData.type==='crystal'){state.crystal++;saveGame();render();playTone(520,.08)}
      if(nearest.userData.type==='fuel'){state.fuel++;saveGame();render();playTone(620,.08)}
      showToast(`+1 ${nearest.userData.name}`); nearest.visible=false; setTimeout(()=>{nearest.visible=true},8000);
    }
    window.addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')interact()});
    window.addEventListener('keyup',e=>{keys[e.code]=false});
    canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')canvas.requestPointerLock?.()});
    window.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas){yaw-=e.movementX*.0022;pitch=Math.max(-.55,Math.min(.48,pitch-e.movementY*.0018))}});

    function touchButton(id,key){const b=$(id);if(!b)return;b.addEventListener('pointerdown',()=>keys[key]=true);b.addEventListener('pointerup',()=>keys[key]=false);b.addEventListener('pointercancel',()=>keys[key]=false)}
    touchButton('move-forward','KeyW');touchButton('move-back','KeyS');touchButton('move-left','KeyA');touchButton('move-right','KeyD');
    canvas.addEventListener('dblclick',interact);

    function resize(){const r=canvas.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix()}
    window.addEventListener('resize',resize);resize();

    function animate(time){
      const dt=Math.min(.05,(time-(animate.last||time))/1000);animate.last=time;
      const underwater=camera.position.y<.55 && camera.position.z>-36 && camera.position.x>2 && camera.position.x<38;
      forward.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));
      const move=new THREE.Vector3();if(keys.KeyW)move.add(forward);if(keys.KeyS)move.sub(forward);if(keys.KeyD)move.add(right);if(keys.KeyA)move.sub(right);
      if(move.lengthSq()){move.normalize().multiplyScalar((underwater?3.1:4.5)*dt);camera.position.add(move);camera.position.x=THREE.MathUtils.clamp(camera.position.x,-46,46);camera.position.z=THREE.MathUtils.clamp(camera.position.z,-46,46)}
      camera.position.y=underwater?THREE.MathUtils.clamp(camera.position.y-dt*.2,-.4,1):THREE.MathUtils.clamp(camera.position.y+dt*.35,1.7,2.4);
      camera.rotation.set(pitch,yaw,0,'YXZ');
      nearest=null;let nearestDist=5;
      nodes.forEach(n=>{if(!n.visible)return;const d=n.position.distanceTo(camera.position);if(d<nearestDist){nearestDist=d;nearest=n}n.rotation.y=time*.0008;n.children.forEach((g,i)=>{if(i<5)g.position.y=.55+Math.abs(i-2)*.12+Math.sin(time*.003+i)*.08})});
      const label=$('interaction-label');label.classList.toggle('show',!!nearest);if(nearest)label.textContent=`${nearest.userData.action} ${nearest.userData.name} · E`;
      water.material.opacity=underwater?.68:.82;scene.fog.color.set(underwater?'#3e7478':'#8ca8a5');scene.background.set(underwater?'#3e7478':'#9bc2c7');
      renderer.render(scene,camera);requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);return {scene,camera,renderer};
  }
  loadGame();
  render();
  const scene = initCanvas();
  $('mine-button').addEventListener('click', mine);
  $('repair-hull').addEventListener('click', () => completeTask('hull'));
  $('repair-core').addEventListener('click', () => completeTask('core'));
  $('load-fuel').addEventListener('click', () => completeTask('fuel'));
  $('launch-button').addEventListener('click', () => {
    if (state.hull >= 100 && state.core >= 30 && state.loadedFuel >= 50) {
      state.launched = true; saveGame(); $('victory-overlay').hidden = false; playTone(660, .35);
    }
  });
  $('continue-button').addEventListener('click', () => { $('victory-overlay').hidden = true; state.launched = false; saveGame(); });
  $('help-button').addEventListener('click', () => { $('help-modal').hidden = false; });
  $('close-help').addEventListener('click', () => { $('help-modal').hidden = true; });
  $('okay-help').addEventListener('click', () => { $('help-modal').hidden = true; });
  $('help-modal').addEventListener('click', event => { if (event.target === $('help-modal')) $('help-modal').hidden = true; });
  $('sound-toggle').addEventListener('click', event => {
    soundOn = !soundOn; event.currentTarget.classList.toggle('sound-on', soundOn);
    event.currentTarget.style.color = soundOn ? 'var(--warm-bright)' : '';
    showToast(soundOn ? 'SIGNAL TONES · ON' : 'SIGNAL TONES · OFF');
    if (soundOn) playTone(440, .09);
  });
  document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !event.repeat && !/INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) { event.preventDefault(); mine(); }
    if (event.key === 'Escape') { $('help-modal').hidden = true; $('victory-overlay').hidden = true; }
  });
  setInterval(() => { updateClock(); render(); }, 1000);
  setInterval(saveGame, 5000);
  window.addEventListener('beforeunload', saveGame);
  requestAnimationFrame(frame);
})();
