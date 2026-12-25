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
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, dpr = 1;
    const stars = Array.from({ length: 54 }, (_, index) => ({ x: ((index * 127.1) % 997) / 997, y: ((index * 83.7) % 321) / 321, r: (index % 3 + 1) * .45, phase: index * 1.71 }));
    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2); width = rect.width; height = rect.height;
      canvas.width = Math.max(1, width * dpr); canvas.height = Math.max(1, height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(performance.now());
    }
    function hill(points, color) {
      ctx.beginPath(); ctx.moveTo(0, height);
      points.forEach(([x, y]) => ctx.lineTo(x * width, y * height));
      ctx.lineTo(width, height); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    }
    function draw(time) {
      if (!width || !height) return;
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#526e75'); sky.addColorStop(.49, '#b38b72'); sky.addColorStop(1, '#443b38');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
      stars.forEach(star => { ctx.globalAlpha = .25 + Math.sin(time * .001 + star.phase) * .14; ctx.fillStyle = '#fff0ce'; ctx.beginPath(); ctx.arc(star.x * width, star.y * height * .63, star.r, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1;
      const sunX = width * .73, sunY = height * .34, sunR = Math.min(width, height) * .14;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * .15, sunX, sunY, sunR * 2.5);
      sunGlow.addColorStop(0, '#e9b88a55'); sunGlow.addColorStop(1, '#e9b88a00'); ctx.fillStyle = sunGlow; ctx.fillRect(sunX - sunR * 3, sunY - sunR * 3, sunR * 6, sunR * 6);
      ctx.fillStyle = '#eac49b'; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d5a88c55'; ctx.beginPath(); ctx.arc(sunX + sunR * .2, sunY - sunR * .1, sunR * .79, 0, Math.PI * 2); ctx.fill();
      hill([[0,.61],[.1,.51],[.21,.58],[.31,.49],[.42,.57],[.56,.46],[.68,.53],[.79,.45],[.9,.54],[1,.48]], '#735c50');
      hill([[0,.7],[.12,.62],[.22,.66],[.34,.57],[.48,.68],[.6,.59],[.76,.65],[.86,.56],[1,.64]], '#624b42');
      hill([[0,.73],[.1,.71],[.23,.69],[.37,.71],[.49,.67],[.63,.72],[.76,.69],[.89,.73],[1,.67]], '#8d6852');
      const ground = ctx.createLinearGradient(0, height * .68, 0, height);
      ground.addColorStop(0, '#855e48'); ground.addColorStop(1, '#423d39'); ctx.fillStyle = ground; ctx.fillRect(0, height * .68, width, height * .32);
      ctx.fillStyle = '#b17d5a';
      for (let i = 0; i < 15; i++) {
        const x = ((i * 97.3 + 28) % 997) / 997 * width; const y = height * (.74 + ((i * 43) % 220) / 1000);
        const s = 2 + (i % 4) * 1.4; ctx.beginPath(); ctx.ellipse(x, y, s * 1.8, s, -.2, 0, Math.PI * 2); ctx.fill();
      }
      // Wrecked lander silhouette
      const sx = width * .48, sy = height * .69;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(-.12);
      ctx.fillStyle = '#333c3b'; ctx.beginPath(); ctx.moveTo(-31, 0); ctx.lineTo(-16, -21); ctx.lineTo(3, -25); ctx.lineTo(15, -12); ctx.lineTo(38, -4); ctx.lineTo(25, 4); ctx.lineTo(4, -2); ctx.lineTo(-8, 7); ctx.lineTo(-23, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#49534d'; ctx.beginPath(); ctx.moveTo(-7, -21); ctx.lineTo(1, -38); ctx.lineTo(6, -38); ctx.lineTo(10, -13); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d5a072'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-23, 4); ctx.lineTo(-31, 17); ctx.moveTo(18, 0); ctx.lineTo(23, 15); ctx.stroke();
      ctx.fillStyle = '#e89a5c'; ctx.shadowColor = '#ff9c4c'; ctx.shadowBlur = 13; ctx.beginPath(); ctx.ellipse(-8, -8, 3, 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      // Foreground ridges
      ctx.strokeStyle = '#d19a6d45'; ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) { ctx.beginPath(); const y = height * (.81 + i * .03); ctx.moveTo(0, y); ctx.bezierCurveTo(width * .3, y - 12, width * .65, y + 9, width, y - 4); ctx.stroke(); }
    }
    window.addEventListener('resize', resize); resize();
    return { draw };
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
