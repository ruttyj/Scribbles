// ============================================================
//  Procedural 3D ship models — built from primitives.
//  Forward is +Z. Turret rotates around local Y.
//  Each builder returns { group, turret, engineGlows, muzzle, radius, flames }
// ============================================================
import * as THREE from 'three';
import { CFG } from './config.js';

const hullMat = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color, metalness: 0.72, roughness: 0.3, flatShading: false, ...opts,
});
const darkMat = (color) => new THREE.MeshStandardMaterial({
  color, metalness: 0.55, roughness: 0.55,
});
const glowMat = (color, intensity = 2.2) => new THREE.MeshStandardMaterial({
  color: 0x0a0a12, emissive: color, emissiveIntensity: intensity, metalness: 0.2, roughness: 0.4,
});

// Additive engine-flame cone. Origin sits at the nozzle; the cone extends
// backwards (-Z) after rotation. Ship.update scales it with throttle.
function makeFlame(color, radius, len) {
  const geo = new THREE.ConeGeometry(radius, len, 10, 1, true);
  geo.translate(0, len / 2, 0); // base at origin, tip at +Y*len
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; // local +Y -> world -Z (tip trails behind)
  m.scale.y = 0.001;
  m.visible = false;
  m.renderOrder = 5;
  return m;
}

// small emissive sphere (nav lights / beacons)
function bulb(color, r = 0.07, intensity = 3) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), glowMat(color, intensity));
}

function castShadow(mesh) { mesh.castShadow = true; return mesh; }

// ------------------------------------------------------------
//  VANGUARD — sleek cyan interceptor (player default)
// ------------------------------------------------------------
function buildPlayer() {
  const g = new THREE.Group();
  const accent = 0x35f0ff;
  const flames = [];
  const engineGlows = [];

  const mHull = hullMat(0xa8bdd6);
  const mDark = darkMat(0x1d2635);
  const mAccent = glowMat(accent, 2.4);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x06202c, emissive: 0x1899b8, emissiveIntensity: 1.1,
    metalness: 0.1, roughness: 0.12, transparent: true, opacity: 0.92,
  });

  // fuselage: elongated hex drum, flattened
  const body = castShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.78, 3.5, 6, 1), mHull));
  body.rotation.x = Math.PI / 2;
  body.scale.set(1, 1, 0.55);

  // nose tip
  const nose = castShadow(new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.25, 6), mHull));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, 2.35);
  const noseLight = bulb(accent, 0.06, 3.2);
  noseLight.position.set(0, 0.02, 2.98);

  // canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), canopyMat);
  canopy.scale.set(0.8, 0.55, 1.5);
  canopy.position.set(0, 0.33, 0.6);

  // dorsal fin
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 1.05), mDark);
  fin.position.set(0, 0.52, -1.35);
  fin.rotation.x = -0.18;
  const finStrip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.8), mAccent);
  finStrip.position.set(0, 0.82, -1.4);
  finStrip.rotation.x = -0.18;

  // belly plate
  const belly = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 2.7), mDark);
  belly.position.set(0, -0.42, -0.15);

  // wings (swept) + leading-edge strips + tip pods + nav lights
  for (const side of [-1, 1]) {
    const wing = castShadow(new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.09, 0.95), mHull));
    wing.position.set(side * 1.35, -0.02, -0.55);
    wing.rotation.y = side * 0.45;
    wing.rotation.z = -side * 0.1;

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.035, 0.09), mAccent);
    strip.position.set(side * 1.28, 0.045, -0.13);
    strip.rotation.y = side * 0.45;

    const pod = castShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.72, 8), mDark));
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 2.22, 0.05, -0.98);

    const nav = bulb(side < 0 ? 0xff3355 : 0x33ff88, 0.065, 3);
    nav.position.set(side * 2.24, 0.1, -1.05);

    g.add(wing, strip, pod, nav);
  }

  // hull accent strips along fuselage
  for (const side of [-1, 1]) {
    const hs = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.3), mAccent);
    hs.position.set(side * 0.55, 0.08, 0.25);
    g.add(hs);
  }

  // greebles on hull top
  const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.7), mDark);
  g1.position.set(-0.25, 0.34, -0.5);
  const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.45), mDark);
  g2.position.set(0.3, 0.36, -0.9);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.55, 6), mDark);
  ant.position.set(-0.3, 0.62, -1.15);
  g.add(g1, g2, ant);

  // engine pods + glow discs + flames
  for (const side of [-1, 1]) {
    const eng = castShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.37, 1.15, 10), mDark));
    eng.rotation.x = Math.PI / 2;
    eng.position.set(side * 0.62, -0.02, -1.75);

    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.25, 16), glowMat(accent, 3));
    glow.position.set(side * 0.62, -0.02, -2.33);
    glow.rotation.y = Math.PI;
    engineGlows.push(glow);

    const flame = makeFlame(0x7deeff, 0.23, 1.7);
    flame.position.set(side * 0.62, -0.02, -2.3);
    flames.push(flame);
    g.add(eng, glow, flame);
  }

  // turret
  const turret = new THREE.Group();
  turret.position.set(0, 0.48, 0.95);
  const tbase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.24, 12), mDark);
  const tbarrel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.95), mHull);
  tbarrel.position.set(0, 0.06, 0.5);
  const ttip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.22), mAccent);
  ttip.position.set(0, 0.06, 1.02);
  turret.add(tbase, tbarrel, ttip);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.06, 1.18);
  turret.add(muzzle);

  g.add(body, nose, noseLight, canopy, fin, finStrip, belly, turret);
  return { group: g, turret, engineGlows, muzzle, radius: 1.5, flames };
}

// ------------------------------------------------------------
//  CRIMSON FANG — angular grunt interceptor
// ------------------------------------------------------------
function buildGrunt() {
  const g = new THREE.Group();
  const accent = 0xff3355;
  const flames = [];
  const engineGlows = [];

  const mHull = hullMat(0x5a1626);
  const mDark = darkMat(0x1c0a12);
  const mAccent = glowMat(accent, 2.6);

  // wedge hull: 4-sided cone pointing forward
  const body = castShadow(new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 4), mHull));
  body.rotation.x = Math.PI / 2;
  body.rotation.y = Math.PI / 4;
  body.scale.set(1, 1, 0.6);
  body.position.set(0, 0, 0.4);

  // brow plate (glowing eye strip)
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), mAccent);
  eye.position.set(0, 0.12, 1.35);
  eye.rotation.x = 0.25;

  // forward-swept blades
  for (const side of [-1, 1]) {
    const blade = castShadow(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.55), mDark));
    blade.position.set(side * 1.15, 0, 0.75);
    blade.rotation.y = -side * 0.55;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.03, 0.06), mAccent);
    edge.position.set(side * 1.1, 0.04, 0.95);
    edge.rotation.y = -side * 0.55;
    g.add(blade, edge);
  }

  // rear block + single big engine
  const rear = castShadow(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 1.0), mDark));
  rear.position.set(0, 0, -1.2);
  const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.8, 10), mDark);
  eng.rotation.x = Math.PI / 2;
  eng.position.set(0, 0, -1.85);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), glowMat(accent, 3));
  glow.position.set(0, 0, -2.26);
  glow.rotation.y = Math.PI;
  engineGlows.push(glow);
  const flame = makeFlame(0xff7755, 0.3, 2.0);
  flame.position.set(0, 0, -2.24);
  flames.push(flame);

  // turret (small, single barrel)
  const turret = new THREE.Group();
  turret.position.set(0, 0.42, 0.3);
  const tbase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.2, 10), mDark);
  const tbarrel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.8), mHull);
  tbarrel.position.set(0, 0.05, 0.42);
  turret.add(tbase, tbarrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, 0.9);
  turret.add(muzzle);

  g.add(body, eye, rear, eng, glow, flame, turret);
  return { group: g, turret, engineGlows, muzzle, radius: 1.35, flames };
}

// ------------------------------------------------------------
//  AMBER DART — fast striker
// ------------------------------------------------------------
function buildRunner() {
  const g = new THREE.Group();
  const accent = 0xffb020;
  const flames = [];
  const engineGlows = [];

  const mHull = hullMat(0x8a5a10);
  const mDark = darkMat(0x241505);
  const mAccent = glowMat(accent, 2.6);

  // long slim dart hull
  const body = castShadow(new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.6, 3), mHull));
  body.rotation.x = Math.PI / 2;
  body.rotation.y = Math.PI; // flat side up
  body.scale.set(1, 1, 0.5);
  body.position.set(0, 0, 0.3);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 2.4), mAccent);
  spine.position.set(0, 0.2, 0.2);

  // long swept fins
  for (const side of [-1, 1]) {
    const fin = castShadow(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.4), mDark));
    fin.position.set(side * 1.2, -0.05, -0.8);
    fin.rotation.y = side * 0.7;
    fin.rotation.z = -side * 0.12;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.05), mAccent);
    edge.position.set(side * 1.15, 0.0, -0.62);
    edge.rotation.y = side * 0.7;
    g.add(fin, edge);
  }

  // twin small engines
  for (const side of [-1, 1]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8), mDark);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(side * 0.35, 0, -1.5);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), glowMat(accent, 3));
    glow.position.set(side * 0.35, 0, -1.86);
    glow.rotation.y = Math.PI;
    engineGlows.push(glow);
    const flame = makeFlame(0xffd070, 0.13, 1.3);
    flame.position.set(side * 0.35, 0, -1.84);
    flames.push(flame);
    g.add(eng, glow, flame);
  }

  // turret (thin needle barrel)
  const turret = new THREE.Group();
  turret.position.set(0, 0.3, 0.7);
  const tbase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.18, 8), mDark);
  const tbarrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.7), mHull);
  tbarrel.position.set(0, 0.04, 0.38);
  turret.add(tbase, tbarrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.04, 0.8);
  turret.add(muzzle);

  g.add(body, spine, turret);
  return { group: g, turret, engineGlows, muzzle, radius: 1.15, flames };
}

// ------------------------------------------------------------
//  VIOLET BULWARK — heavy gunship
// ------------------------------------------------------------
function buildTank() {
  const g = new THREE.Group();
  const accent = 0xb44cff;
  const flames = [];
  const engineGlows = [];

  const mHull = hullMat(0x3a1a55);
  const mArmor = hullMat(0x2a1040);
  const mDark = darkMat(0x150822);
  const mAccent = glowMat(accent, 2.4);

  // wide octagonal hull + stacked armor plate
  const body = castShadow(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 2.8, 8), mHull));
  body.rotation.x = Math.PI / 2;
  body.scale.set(1, 1, 0.62);
  const plate = castShadow(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.42, 1.2, 8), mArmor));
  plate.rotation.x = Math.PI / 2;
  plate.rotation.y = Math.PI / 8;
  plate.scale.set(1, 1, 0.55);
  plate.position.set(0, 0.18, 0);

  // prow wedge
  const prow = castShadow(new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.1, 4), mArmor));
  prow.rotation.x = Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.scale.set(1, 1, 0.5);
  prow.position.set(0, -0.05, 1.85);

  // glowing vents on flanks
  for (const side of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 1.4), mAccent);
    vent.position.set(side * 1.18, 0.05, -0.2);
    g.add(vent);
  }

  // shoulder cannons
  for (const side of [-1, 1]) {
    const mount = castShadow(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 1.6), mDark));
    mount.position.set(side * 1.35, 0.35, 0.2);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 8), mArmor);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 1.35, 0.35, 1.1);
    const tip = bulb(accent, 0.07, 2.6);
    tip.position.set(side * 1.35, 0.35, 1.68);
    g.add(mount, barrel, tip);
  }

  // twin heavy engines
  for (const side of [-1, 1]) {
    const eng = castShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.2, 10), mDark));
    eng.rotation.x = Math.PI / 2;
    eng.position.set(side * 0.7, -0.05, -1.9);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), glowMat(accent, 3));
    glow.position.set(side * 0.7, -0.05, -2.51);
    glow.rotation.y = Math.PI;
    engineGlows.push(glow);
    const flame = makeFlame(0xd08cff, 0.32, 2.2);
    flame.position.set(side * 0.7, -0.05, -2.49);
    flames.push(flame);
    g.add(eng, glow, flame);
  }

  // heavy turret: double barrel
  const turret = new THREE.Group();
  turret.position.set(0, 0.72, 0.5);
  const tbase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.34, 10), mDark);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.34, 0.9), mArmor);
  housing.position.set(0, 0.25, 0);
  turret.add(tbase, housing);
  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.2), mHull);
    barrel.position.set(side * 0.2, 0.25, 0.9);
    turret.add(barrel);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.25, 1.5);
  turret.add(muzzle);

  g.add(body, plate, prow, turret);
  return { group: g, turret, engineGlows, muzzle, radius: 1.8, flames };
}

export const SHIP_BUILDERS = {
  player: buildPlayer,
  grunt: buildGrunt,
  runner: buildRunner,
  tank: buildTank,
};