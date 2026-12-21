// ============================================================
//  NEON ARENA — main game
// ============================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { CFG, COLORS } from './config.js';
import { AudioEngine } from './audio.js';
import { ParticleSystem, TracerPool, Shockwaves, FlashLights } from './fx.js';
import { buildWorld } from './world.js';
import { Ship, wrapPos, wrapDelta } from './entities.js';
import { ShipPreview } from './preview.js';

const W = CFG.arena.w, H = CFG.arena.h;

// ---------- player ship presets ----------
const PLAYER_PRESETS = {
  vanguard:   { builder: 'player', label: 'VANGUARD',   desc: 'Balanced attack ship',   color: 0x18e0ff, mods: {} },
  wasp:       { builder: 'runner', label: 'WASP',       desc: 'Fast striker, light armor', color: 0xffaa22, mods: { speed: 1.55, hp: 0.55, dmg: 0.8, fireRate: 0.85, radius: 0.85 } },
  juggernaut: { builder: 'tank',   label: 'JUGGERNAUT', desc: 'Slow, heavily armored',  color: 0xaa44ff, mods: { speed: 0.72, hp: 2.3, dmg: 1.6, fireRate: 1.5, radius: 1.3 } },
};

// ---------- globals ----------
let renderer, scene, camera, composer, bloomPass;
let world, particles, tracers, shockwaves, flashLights, audio;
let shipPreview = null;
let player = null;
let enemies = [];
let pickups = [];
let obstacles = [];
const keys = {};
const mouse = { x: 0, y: 0, down: false, ndc: new THREE.Vector2() };
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aimPoint = new THREE.Vector3();

const state = {
  mode: 'menu',           // menu | shipselect | playing | paused | gameover
  score: 0,
  wave: 0,
  waveActive: false,
  spawnQueue: 0,
  spawnTimer: 0,
  shake: 0,
  baseCamPos: new THREE.Vector3(),
  preset: 'vanguard',
  time: 0,
  kills: 0,
};

const $ = id => document.getElementById(id);

// ---------- persistent preferences (best score, mute) ----------
const STORE = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode etc. */ } },
};
const getBest = () => STORE.get('neon-arena-best', { score: 0, wave: 0 });
function saveBest(score, wave) {
  const b = getBest();
  const isRecord = score > b.score;
  STORE.set('neon-arena-best', { score: Math.max(score, b.score), wave: Math.max(wave, b.wave) });
  return isRecord;
}
function refreshBestUI() {
  const b = getBest();
  const has = b.score > 0;
  $('best-line').style.display = has ? 'block' : 'none';
  $('best-score').textContent = b.score.toLocaleString();
  $('best-line-go').style.display = has ? 'block' : 'none';
  $('best-score-go').textContent = b.score.toLocaleString();
}

// ============================================================
//  Boot
// ============================================================
function boot() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  $('app').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.bg);
  scene.fog = new THREE.Fog(COLORS.fog, 210, 520);

  camera = new THREE.PerspectiveCamera(CFG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 900);

  world = buildWorld(scene);
  obstacles = world.obstacles;

  particles = new ParticleSystem(scene, CFG.fx.maxParticles);
  tracers = new TracerPool(scene, 240);
  shockwaves = new Shockwaves(scene, 14);
  flashLights = new FlashLights(scene, 8);
  audio = new AudioEngine();

  // post-processing: bloom for the glow
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    CFG.fx.bloom.strength, CFG.fx.bloom.radius, CFG.fx.bloom.threshold
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  fitCamera();
  bindInput();
  buildShipSelect();
  try {
    shipPreview = new ShipPreview($('ship-preview'));
    const p0 = PLAYER_PRESETS[state.preset];
    shipPreview.setShip(p0.builder, p0.color, p0.label);
  } catch (e) {
    shipPreview = null;
    window.__errors.push('preview: ' + (e && e.message ? e.message : String(e)));
  }
  if (STORE.get('neon-arena-muted', false)) { audio.muted = true; $('btn-mute').textContent = '🔇'; }
  refreshBestUI();
  setMode('menu');

  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); });

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05; // clamp big frames
    state.time += dt;
    update(dt);
    composer.render();
  }
  requestAnimationFrame(loop);
}

// ---------- camera fit: frame the whole arena ----------
function fitCamera() {
  const t = CFG.camera.tilt;
  const dir = new THREE.Vector3(0, Math.cos(t), -Math.sin(t));
  const corners = [
    new THREE.Vector3(-W / 2, 0, -H / 2), new THREE.Vector3(W / 2, 0, -H / 2),
    new THREE.Vector3(W / 2, 0, H / 2), new THREE.Vector3(-W / 2, 0, H / 2),
  ];
  camera.aspect = window.innerWidth / window.innerHeight;
  let D = 120;
  const pad = 0.05;
  for (let iter = 0; iter < 30; iter++) {
    camera.position.copy(dir).multiplyScalar(D);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    let maxAbs = 0;
    const v = new THREE.Vector3();
    for (const c of corners) {
      v.copy(c).project(camera);
      maxAbs = Math.max(maxAbs, Math.abs(v.x), Math.abs(v.y));
    }
    const target = 1 - pad;
    if (Math.abs(maxAbs - target) < 0.003) break;
    D = THREE.MathUtils.clamp(D * (maxAbs / target), 30, 420);
  }
  state.baseCamPos.copy(camera.position);
}

function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.resolution.set(window.innerWidth, window.innerHeight);
  fitCamera();
}

// ============================================================
//  Input
// ============================================================
function bindInput() {
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    handleMenuKeys(e);
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('mousemove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    mouse.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    const ch = $('crosshair');
    if (ch) { ch.style.left = e.clientX + 'px'; ch.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('mousedown', e => { if (e.button === 0) mouse.down = true; });
  window.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false; mouse.down = false;
    if (state.mode === 'playing') togglePause(); // auto-pause: don't die while tabbed away
  });
}

function updateAimFromMouse() {
  raycaster.setFromCamera(mouse.ndc, camera);
  raycaster.ray.intersectPlane(groundPlane, aimPoint);
  if (!aimPoint) aimPoint.set(0, 0, 0);
}

// ============================================================
//  Mode / menu handling
// ============================================================
function setMode(m) {
  state.mode = m;
  $('menu-start').style.display = m === 'menu' ? 'flex' : 'none';
  $('menu-shipselect').style.display = m === 'shipselect' ? 'flex' : 'none';
  $('menu-pause').style.display = m === 'paused' ? 'flex' : 'none';
  $('menu-gameover').style.display = m === 'gameover' ? 'flex' : 'none';
  $('hud').style.display = (m === 'playing' || m === 'paused') ? 'block' : 'none';
  $('crosshair').style.display = m === 'playing' ? 'block' : 'none';
  renderer.domElement.style.cursor = m === 'playing' ? 'none' : 'default';
  // 3D ship preview only renders while the ship-select menu is open
  if (shipPreview) { if (m === 'shipselect') shipPreview.start(); else shipPreview.stop(); }
  if (m === 'menu') refreshBestUI();
  if (m !== 'playing') $('lowhp').classList.remove('on');
}

function togglePause() {
  if (state.mode === 'playing') {
    $('pause-info').textContent = 'SCORE ' + state.score.toLocaleString() + ' · WAVE ' + state.wave;
    setMode('paused');
  }
  else if (state.mode === 'paused') setMode('playing');
}

function buildShipSelect() {
  const wrap = $('ship-cards');
  wrap.innerHTML = '';
  for (const key of Object.keys(PLAYER_PRESETS)) {
    const p = PLAYER_PRESETS[key];
    const card = document.createElement('div');
    card.className = 'ship-card' + (key === state.preset ? ' sel' : '');
    card.dataset.key = key;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', key === state.preset ? 'true' : 'false');
    card.style.setProperty('--accent', '#' + p.color.toString(16).padStart(6, '0'));
    card.innerHTML = `<div class="ship-name">${p.label}</div><div class="ship-desc">${p.desc}</div>
      <div class="ship-stat"><span>SPEED</span><div class="track"><i style="width:${statBar(p.mods.speed ?? 1)}"></i></div><b class="stat-val">×${(p.mods.speed ?? 1).toFixed(2)}</b></div>
      <div class="ship-stat"><span>ARMOR</span><div class="track"><i style="width:${statBar(p.mods.hp ?? 1)}"></i></div><b class="stat-val">×${(p.mods.hp ?? 1).toFixed(2)}</b></div>
      <div class="ship-stat"><span>FIREPOWER</span><div class="track"><i style="width:${statBar(p.mods.dmg ?? 1)}"></i></div><b class="stat-val">×${(p.mods.dmg ?? 1).toFixed(2)}</b></div>`;
    card.addEventListener('click', () => selectPreset(key));
    wrap.appendChild(card);
  }
}
function selectPreset(key) {
  state.preset = key;
  const p = PLAYER_PRESETS[key];
  const wrap = $('ship-cards');
  [...wrap.children].forEach(c => {
    const sel = c.dataset.key === key;
    c.classList.toggle('sel', sel);
    c.setAttribute('aria-pressed', sel ? 'true' : 'false');
  });
  if (shipPreview) shipPreview.setShip(p.builder, p.color, p.label);
}
// keyboard shortcuts for the menus (called from the global keydown handler)
function handleMenuKeys(e) {
  const m = state.mode;
  if (m === 'menu' && (e.code === 'Enter' || e.code === 'Space')) { $('btn-start').click(); return; }
  if (m === 'shipselect') {
    const order = Object.keys(PLAYER_PRESETS);
    const i = order.indexOf(state.preset);
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') { selectPreset(order[(i + 1) % order.length]); e.preventDefault(); }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') { selectPreset(order[(i + order.length - 1) % order.length]); e.preventDefault(); }
    else if (e.code === 'Enter') { $('btn-launch').click(); }
    else if (e.code === 'Escape') { setMode('menu'); }
    return;
  }
  if (m === 'gameover') {
    if (e.code === 'Enter') $('btn-retry').click();
    else if (e.code === 'Escape') $('btn-menu').click();
  }
}
function statBar(mult) { return Math.round(THREE.MathUtils.clamp(mult, 0.3, 1.8) / 1.8 * 100) + '%'; }

function startGame() {
  audio.init(); audio.resume();
  // reset
  for (const e of enemies) e.dispose(scene);
  enemies = [];
  for (const p of pickups) scene.remove(p.mesh);
  pickups = [];
  state.score = 0; state.wave = 0; state.waveActive = false;
  state.spawnQueue = 0; state.shake = 0;
  state.kills = 0; state.time = 0;

  // player
  const preset = PLAYER_PRESETS[state.preset];
  const base = CFG.player;
  const m = preset.mods;
  player = new Ship(scene, { particles, tracers, shockwaves, flashLights, shake: s => state.shake = Math.max(state.shake, s) }, preset.builder, {
    x: 0, z: 0, isPlayer: true, color: preset.color,
    hp: base.hp * (m.hp ?? 1),
    speed: base.speed * (m.speed ?? 1),
    turn: base.turn,
    fireRate: base.fireRate * (m.fireRate ?? 1),
    dmg: base.dmg * (m.dmg ?? 1),
    projSpeed: base.projSpeed,
    radius: base.radius * (m.radius ?? 1),
  });
  audio.startEngine();
  $('shipname').textContent = preset.label;
  $('hud-bl').classList.remove('dim');
  setMode('playing');
  nextWave();
}

function gameOver() {
  const isRecord = saveBest(state.score, state.wave);
  setMode('gameover');
  audio.stopEngine();
  $('final-score').textContent = state.score.toLocaleString();
  $('final-wave').textContent = state.wave;
  const secs = Math.floor(state.time);
  $('final-time').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  $('final-kills').textContent = state.kills;
  $('new-best').style.display = (isRecord && state.score > 0) ? 'block' : 'none';
  refreshBestUI();
}

// ============================================================
//  Waves
// ============================================================
function nextWave() {
  state.wave++;
  state.waveActive = true;
  state.spawnQueue = CFG.waves.baseCount + CFG.waves.perWave * (state.wave - 1);
  state.spawnTimer = 0.5;
  audio.wave();
  announce('WAVE ' + state.wave);
}

function enemyComposition(wave) {
  // returns list of type strings for this wave
  const list = [];
  const n = CFG.waves.baseCount + CFG.waves.perWave * (wave - 1);
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    if (wave >= 3 && r < 0.18) list.push('tank');
    else if (wave >= 2 && r < 0.5) list.push('runner');
    else list.push('grunt');
  }
  if (wave % 5 === 0) list.push('tank');
  return list;
}

let waveTypes = [];
function spawnEnemy(type) {
  const def = CFG.enemy[type];
  // spawn away from player
  let x, z, tries = 0;
  do {
    x = (Math.random() - 0.5) * (W - 10);
    z = (Math.random() - 0.5) * (H - 10);
    tries++;
  } while (player && Math.hypot(wrapDelta(x - player.pos.x, W), wrapDelta(z - player.pos.z, H)) < 26 && tries < 60);

  const e = new Ship(scene, { particles, tracers, shockwaves, flashLights, shake: s => state.shake = Math.max(state.shake, s * 0.4) }, type, {
    x, z, color: def.color, hp: def.hp, speed: def.speed, turn: def.turn,
    fireRate: def.fireRate, dmg: def.dmg, projSpeed: def.projSpeed, radius: def.radius,
  });
  // spawn-in effect
  particles.burst(x, 1, z, 24, { speed: 12, color: new THREE.Color(def.color), size: 0.6, life: 0.5, up: 0.7 });
  flashLights.flash(x, 1, z, def.color, 50, 0.25);
  enemies.push(e);
}

function updateWaves(dt) {
  if (!state.waveActive) return;
  if (waveTypes.length === 0) waveTypes = enemyComposition(state.wave);
  if (state.spawnQueue > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const type = waveTypes.shift() || 'grunt';
      spawnEnemy(type);
      state.spawnQueue--;
      state.spawnTimer = CFG.waves.spawnDelay * (0.7 + Math.random() * 0.6);
    }
  } else if (enemies.every(e => e.dead)) {
    // wave cleared
    state.waveActive = false;
    const bonus = state.wave * 250;
    state.score += bonus;
    announce('WAVE CLEAR  +' + bonus);
    if (state.wave === 1) $('hud-bl').classList.add('dim'); // control hints no longer needed
    setTimeout(() => { if (state.mode === 'playing') nextWave(); }, 2200);
  }
}

function announce(text) {
  const el = $('announcer');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth; // restart animation
  el.classList.add('show');
}

// ============================================================
//  Player control
// ============================================================
function updatePlayer(dt) {
  if (!player || !player.alive) return;
  updateAimFromMouse();
  // Camera-relative movement: keys map to the direction they appear on screen.
  // "Up" drives away from the camera (toward the back of the field); "right"
  // drives toward the right side of the screen. The camera is fixed (aimed at the
  // arena center), so we build the ground-plane screen basis from the stable base
  // camera position rather than the shake-jittered live camera, keeping controls
  // steady even while the screen shakes.
  const bp = state.baseCamPos;
  const bl = Math.hypot(bp.x, bp.z) || 1;
  const fx = -bp.x / bl, fz = -bp.z / bl;   // into-screen: away from camera, back of field
  const rx =  bp.z / bl, rz = -bp.x / bl;   // screen-right
  let mx = 0, mz = 0;
  if (keys['KeyW'] || keys['ArrowUp'])    { mx += fx; mz += fz; }
  if (keys['KeyS'] || keys['ArrowDown'])  { mx -= fx; mz -= fz; }
  if (keys['KeyD'] || keys['ArrowRight']) { mx += rx; mz += rz; }
  if (keys['KeyA'] || keys['ArrowLeft'])  { mx -= rx; mz -= rz; }
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }       // keep diagonals at the same speed
  player.moveX = mx; player.moveZ = mz;
  player.aimX = aimPoint.x; player.aimZ = aimPoint.z;
  player.firing = mouse.down || keys['Space'];
  player.boost = !!(keys['ShiftLeft'] || keys['ShiftRight']);
  audio.setEngine(Math.min(1, Math.hypot(player.vel.x, player.vel.z) / player.maxSpeed), player.boost);
}

// ============================================================
//  Enemy AI
// ============================================================
function losBlocked(ax, az, bx, bz) {
  // segment a->b vs obstacles, using wrapped local coords from a
  const dx = wrapDelta(bx - ax, W), dz = wrapDelta(bz - az, H);
  const len2 = dx * dx + dz * dz;
  if (len2 < 0.001) return false;
  for (const o of obstacles) {
    const ox = wrapDelta(o.x - ax, W), oz = wrapDelta(o.z - az, H);
    // project obstacle center onto segment
    let t = (ox * dx + oz * dz) / len2;
    t = THREE.MathUtils.clamp(t, 0, 1);
    const px = ox - dx * t, pz = oz - dz * t;
    if (px * px + pz * pz < (o.radius + 0.4) * (o.radius + 0.4)) return true;
  }
  return false;
}

function updateEnemyAI(e, dt) {
  if (!e.alive || !player || !player.alive) { e.moveX = e.moveZ = 0; e.firing = false; return; }
  const dx = wrapDelta(player.pos.x - e.pos.x, W);
  const dz = wrapDelta(player.pos.z - e.pos.z, H);
  const dist = Math.hypot(dx, dz);
  const dirX = dx / (dist || 1), dirZ = dz / (dist || 1);

  // desired stand-off distance per type
  let stand = 26, orbit = 0.6;
  if (e.type === 'runner') { stand = 16; orbit = 1.2; }
  if (e.type === 'tank') { stand = 30; orbit = 0.25; }

  // steering: approach or orbit
  let tx, tz;
  if (dist > stand + 4) { tx = dirX; tz = dirZ; }                    // close in
  else if (dist < stand - 4) { tx = -dirX; tz = -dirZ; }             // back off
  else { tx = -dirZ * orbit + dirX * 0.2; tz = dirX * orbit + dirZ * 0.2; } // strafe/orbit

  // obstacle avoidance: steer around nearby obstacles ahead
  for (const o of obstacles) {
    const ox = wrapDelta(o.x - e.pos.x, W), oz = wrapDelta(o.z - e.pos.z, H);
    const d = Math.hypot(ox, oz);
    const avoidR = o.radius + 4.5;
    if (d < avoidR && d > 0.01) {
      // repulsion weighted by closeness, only if roughly ahead
      const ahead = (ox * tx + oz * tz) / (d || 1);
      if (ahead > -0.2) {
        const w = (1 - d / avoidR) * 2.2;
        tx += (-ox / d) * w; tz += (-oz / d) * w;
      }
    }
  }
  const tl = Math.hypot(tx, tz) || 1;
  e.moveX = tx / tl; e.moveZ = tz / tl;

  // firing: needs line of sight + range
  const range = e.type === 'tank' ? 55 : 46;
  const blocked = losBlocked(e.pos.x, e.pos.z, player.pos.x, player.pos.z);
  e.firing = !blocked && dist < range;
  e.aimX = player.pos.x; e.aimZ = player.pos.z;
  e.boost = e.type === 'runner' && dist > stand + 8;
}

// ============================================================
//  Collisions
// ============================================================
function collideShips() {
  const ships = [player, ...enemies].filter(s => s && s.alive);
  for (let i = 0; i < ships.length; i++) {
    for (let j = i + 1; j < ships.length; j++) {
      const a = ships[i], b = ships[j];
      const dx = wrapDelta(b.pos.x - a.pos.x, W);
      const dz = wrapDelta(b.pos.z - a.pos.z, H);
      const d = Math.hypot(dx, dz);
      const min = a.radius + b.radius;
      if (d < min && d > 0.001) {
        const push = (min - d) / 2;
        const nx = dx / d, nz = dz / d;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        b.pos.x += nx * push; b.pos.z += nz * push;
        // bounce velocities a bit
        a.vel.x -= nx * 4; a.vel.z -= nz * 4;
        b.vel.x += nx * 4; b.vel.z += nz *4;
      }
    }
    // obstacle collision for ship i
    const s = ships[i];
    for (const o of obstacles) {
      const dx = wrapDelta(s.pos.x - o.x, W);
      const dz = wrapDelta(s.pos.z - o.z, H);
      const d = Math.hypot(dx, dz);
      const min = s.radius + o.radius;
      if (d < min && d > 0.001) {
        const nx = dx / d, nz = dz / d;
        s.pos.x = o.x + nx * min;
        s.pos.z = o.z + nz * min;
        // kill velocity into the obstacle
        const vn = s.vel.x * nx + s.vel.z * nz;
        if (vn < 0) { s.vel.x -= nx * vn; s.vel.z -= nz * vn; }
      }
    }
  }
}

function collideTracers() {
  for (const t of tracers.items) {
    if (!t.active) continue;
    // wrap tracer position
    wrapPos(t.pos);
    // vs obstacles
    let hit = false;
    for (const o of obstacles) {
      const dx = wrapDelta(t.pos.x - o.x, W);
      const dz = wrapDelta(t.pos.z - o.z, H);
      if (dx * dx + dz * dz < (o.radius + t.radius) * (o.radius + t.radius)) {
        // spark on obstacle
        particles.burst(t.pos.x, 0.8, t.pos.z, 6, { speed: 8, color: new THREE.Color(0x88bbff), size: 0.3, life: 0.25 });
        flashLights.flash(t.pos.x, 0.8, t.pos.z, 0x88bbff, 14, 0.07);
        hit = true; break;
      }
    }
    if (hit) { tracers.release(t); continue; }
    // vs ships
    const targets = t.owner === 1 ? enemies : (player && player.alive ? [player] : []);
    for (const s of targets) {
      if (!s.alive) continue;
      const dx = wrapDelta(t.pos.x - s.pos.x, W);
      const dz = wrapDelta(t.pos.z - s.pos.z, H);
      if (dx * dx + dz * dz < (s.radius + t.radius) * (s.radius + t.radius)) {
        const killed = s.takeDamage(t.dmg, t.pos.x, t.pos.z);
        audio.hit();
        if (t.owner === 1) {
          // player hit enemy
          if (killed) {
            state.score += Math.round(CFG.enemy[s.type].score * (1 + state.wave * 0.08));
            state.kills++;
            maybeDropPickup(s.pos.x, s.pos.z);
          }
        } else {
          // enemy hit player
          damageFlash();
          state.shake = Math.max(state.shake, 0.35);
          if (killed) { playerDeath(); }
        }
        tracers.release(t);
        break;
      }
    }
  }
}

function maybeDropPickup(x, z) {
  if (Math.random() > 0.28) return;
  const g = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x33ff88, emissiveIntensity: 2.4 })
  );
  g.add(orb);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.06, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x33ff88, emissiveIntensity: 1.6 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.position.set(x, 1, z);
  scene.add(g);
  pickups.push({ mesh: g, x, z, spin: Math.random() * Math.PI });
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.spin += dt * 2.5;
    p.mesh.rotation.y = p.spin;
    p.mesh.position.y = 1 + Math.sin(p.spin * 1.7) * 0.25;
    if (player && player.alive) {
      const dx = wrapDelta(player.pos.x - p.x, W);
      const dz = wrapDelta(player.pos.z - p.z, H);
      if (dx * dx + dz * dz < (player.radius + 1.4) * (player.radius + 1.4)) {
        player.hp = Math.min(player.maxHp, player.hp + 25);
        audio.pickup();
        particles.burst(p.x, 1, p.z, 16, { speed: 9, color: new THREE.Color(0x33ff88), size: 0.4, life: 0.4 });
        scene.remove(p.mesh);
        pickups.splice(i, 1);
      }
    }
  }
}

function playerDeath() {
  // player already exploded via takeDamage->die; show game over shortly
  setTimeout(() => { if (state.mode === 'playing') gameOver(); }, 1200);
}

function damageFlash() {
  const v = $('vignette');
  v.classList.remove('on');
  void v.offsetWidth;
  v.classList.add('on');
}

// ============================================================
//  HUD
// ============================================================
function updateHUD() {
  if (!player) return;
  const hp = Math.max(0, player.hp / player.maxHp);
  $('healthfill').style.width = (hp * 100) + '%';
  $('healthfill').className = hp > 0.5 ? 'hp-hi' : hp > 0.25 ? 'hp-mid' : 'hp-lo';
  $('healthtext').textContent = Math.max(0, Math.ceil(player.hp));
  $('score').textContent = state.score.toLocaleString();
  $('wave').textContent = state.wave;
  $('enemies-left').textContent = enemies.filter(e => e.alive).length + state.spawnQueue;
  // boost bar = throttle
  const sp = Math.min(1, Math.hypot(player.vel.x, player.vel.z) / player.maxSpeed);
  $('boostfill').style.width = (sp * 100) + '%';
  // low-HP warning vignette (pulses while at 25% HP or less)
  $('lowhp').classList.toggle('on', hp > 0 && hp <= 0.25);
}

// ============================================================
//  Main update
// ============================================================
function update(dt) {
  // shake decay
  state.shake = Math.max(0, state.shake - dt * 2.2);
  // NOTE: state.time is advanced once per frame in loop() — do not add it here too.
  if (world && world.animate) world.animate(state.time, dt);

  if (state.mode === 'playing') {
    updatePlayer(dt);
    for (const e of enemies) updateEnemyAI(e, dt);
    if (player) player.update(dt, scene);
    for (const e of enemies) if (!e.dead) e.update(dt, scene);
    collideShips();
    tracers.update(dt);
    collideTracers();
    updatePickups(dt);
    updateWaves(dt);
    updateHUD();

    // cleanup dead enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].dead) { enemies[i].dispose(scene); enemies.splice(i, 1); }
    }
    // player death cleanup handled in gameOver
  }

  // fx always update (so explosions finish during pause/gameover visuals)
  particles.update(dt);
  shockwaves.update(dt);
  flashLights.update(dt);

  // camera: base pos + shake
  const sh = state.shake;
  camera.position.set(
    state.baseCamPos.x + (Math.random() - 0.5) * sh,
    state.baseCamPos.y + (Math.random() - 0.5) * sh * 0.6,
    state.baseCamPos.z + (Math.random() - 0.5) * sh
  );
  camera.lookAt((Math.random() - 0.5) * sh * 0.5, 0, (Math.random() - 0.5) * sh * 0.5);
}

// ============================================================
//  Wire up UI buttons
// ============================================================
function wireUI() {
  $('btn-start').addEventListener('click', () => setMode('shipselect'));
  $('btn-launch').addEventListener('click', startGame);
  $('btn-resume').addEventListener('click', () => setMode('playing'));
  $('btn-quit').addEventListener('click', () => { setMode('menu'); if (player) { player.dispose(scene); player = null; } });
  $('btn-retry').addEventListener('click', startGame);
  $('btn-menu').addEventListener('click', () => { setMode('menu'); if (player) { player.dispose(scene); player = null; } });
  $('btn-mute').addEventListener('click', () => {
    audio.muted = !audio.muted;
    STORE.set('neon-arena-muted', audio.muted);
    $('btn-mute').textContent = audio.muted ? '🔇' : '🔊';
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  });
}

// debug/test hook (harmless in production)
window.__errors = [];
window.addEventListener('error', e => window.__errors.push(
  (e.message || 'err') + ' @ ' + (e.filename || '?') + ':' + (e.lineno || '?') + ':' + (e.colno || '?') +
  (e.error && e.error.stack ? ' | ' + String(e.error.stack).split('\n').slice(0, 3).join(' <- ') : '')
));
window.addEventListener('unhandledrejection', e => window.__errors.push('rejection: ' + String(e.reason)));
window.__GAME__ = {
  get state() { return state; },
  get player() { return player; },
  get enemies() { return enemies; },
  get pickups() { return pickups; },
  get tracers() { return tracers; },
  get camera() { return camera; },
  get mouse() { return mouse; },
  get obstacles() { return obstacles; },
  get THREE() { return THREE; },
  get gameOver() { return gameOver; },
  get audio() { return audio; },
  CFG,
};

// go
function bootSafe() {
  try { boot(); wireUI(); }
  catch (e) { window.__errors.push('BOOT FAIL: ' + (e && e.stack ? e.stack.split('\n').slice(0,4).join(' <- ') : String(e))); throw e; }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootSafe);
} else {
  bootSafe();
}