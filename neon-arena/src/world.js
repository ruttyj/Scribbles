// ============================================================
//  World — arena floor, walls, obstacles, atmosphere
// ============================================================
import * as THREE from 'three';
import { CFG } from './config.js';

const W = CFG.arena.w, H = CFG.arena.h;

// ---------- floor texture ----------
function makeFloorTexture() {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d');

  // base
  x.fillStyle = '#05070f';
  x.fillRect(0, 0, s, s);

  // center glow
  const grad = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.55);
  grad.addColorStop(0, 'rgba(18,110,150,0.16)');
  grad.addColorStop(0.5, 'rgba(10,60,90,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = grad;
  x.fillRect(0, 0, s, s);

  // faint diagonal hatch (tech panels)
  x.strokeStyle = 'rgba(120,180,255,0.028)';
  x.lineWidth = 1;
  for (let i = -s; i < s * 2; i += 46) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + s, s); x.stroke();
    x.beginPath(); x.moveTo(i + s, 0); x.lineTo(i, s); x.stroke();
  }

  // grid
  const grid = 32;
  x.strokeStyle = 'rgba(0,215,255,0.09)';
  x.lineWidth = 1;
  for (let i = 0; i <= s; i += grid) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, s); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(s, i); x.stroke();
  }
  x.strokeStyle = 'rgba(0,235,255,0.2)';
  x.lineWidth = 1.6;
  for (let i = 0; i <= s; i += grid * 4) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, s); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(s, i); x.stroke();
  }

  // scattered panel plates
  for (let i = 0; i < 26; i++) {
    const pw = 40 + Math.random() * 120, ph = 40 + Math.random() * 120;
    const px = Math.random() * (s - pw), py = Math.random() * (s - ph);
    x.fillStyle = 'rgba(255,255,255,0.016)';
    x.fillRect(px, py, pw, ph);
    x.strokeStyle = 'rgba(140,200,255,0.05)';
    x.strokeRect(px, py, pw, ph);
  }

  // center emblem: rings + ticks
  x.strokeStyle = 'rgba(0,230,255,0.22)';
  x.lineWidth = 2;
  for (const r of [26, 60, 100]) {
    x.beginPath(); x.arc(s / 2, s / 2, r, 0, Math.PI * 2); x.stroke();
  }
  x.lineWidth = 3;
  for (let a = 0; a < 4; a++) {
    const ang = a * Math.PI / 2 + Math.PI / 4;
    x.beginPath();
    x.moveTo(s / 2 + Math.cos(ang) * 66, s / 2 + Math.sin(ang) * 66);
    x.lineTo(s / 2 + Math.cos(ang) * 94, s / 2 + Math.sin(ang) * 94);
    x.stroke();
  }

  // edge warning glow (hints at the wrap boundary)
  const edge = 26;
  const mkEdge = (gx0, gy0, gx1, gy1, rx, ry, rw, rh) => {
    const g2 = x.createLinearGradient(gx0, gy0, gx1, gy1);
    g2.addColorStop(0, 'rgba(255,60,180,0.20)');
    g2.addColorStop(1, 'rgba(255,60,180,0)');
    x.fillStyle = g2;
    x.fillRect(rx, ry, rw, rh);
  };
  mkEdge(0, 0, edge, 0, 0, 0, edge, s);
  mkEdge(s, 0, s - edge, 0, s - edge, 0, edge, s);
  mkEdge(0, 0, 0, edge, 0, 0, s, edge);
  mkEdge(0, s, 0, s - edge, 0, s - edge, s, edge);

  // speckle noise
  x.fillStyle = 'rgba(255,255,255,0.022)';
  for (let i = 0; i < 1600; i++) {
    x.fillRect(Math.random() * s, Math.random() * s, 1.4, 1.4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

// ---------- boundary force-field wall texture ----------
function makeWallTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 128;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(0,225,255,0.55)');
  grad.addColorStop(0.35, 'rgba(0,190,255,0.16)');
  grad.addColorStop(1, 'rgba(0,160,255,0)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 32, 128);
  // horizontal scan lines
  x.fillStyle = 'rgba(160,240,255,0.16)';
  for (let y = 8; y < 128; y += 14) x.fillRect(0, y, 32, 1.6);
  return new THREE.CanvasTexture(c);
}

// ---------- soft radial glow sprite texture (nebulae) ----------
function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// ---------- obstacles ----------
function buildObstacle(type) {
  const g = new THREE.Group();
  const animated = [];

  if (type === 'pillar') {
    const r = 2.3;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.3, r * 1.5, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: 0x101828, metalness: 0.6, roughness: 0.5 })
    );
    base.position.y = 0.27;
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.78, r, 5.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x182238, metalness: 0.65, roughness: 0.42 })
    );
    col.position.y = 3.2;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.5, r * 0.82, 0.7, 6),
      new THREE.MeshStandardMaterial({ color: 0x223050, metalness: 0.7, roughness: 0.35 })
    );
    cap.position.y = 6.2;
    // glow bands
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a12, emissive: 0x22d3ee, emissiveIntensity: 2.0, roughness: 0.4,
    });
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, 0.07, 8, 6), bandMat);
    band1.rotation.x = Math.PI / 2;
    band1.position.y = 1.8;
    const band2 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.84, 0.07, 8, 6), bandMat);
    band2.rotation.x = Math.PI / 2;
    band2.position.y = 4.4;
    // floating ring (animated)
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r * 1.25, 0.06, 8, 40),
      new THREE.MeshStandardMaterial({
        color: 0x0a0a12, emissive: 0x8a5cff, emissiveIntensity: 2.2, roughness: 0.4,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 7.1;
    animated.push({ kind: 'ring', obj: ring, baseY: 7.1 });
    g.add(base, col, cap, band1, band2, ring);
    return { mesh: g, radius: r, animated };
  }

  if (type === 'rock') {
    // crystal cluster: dark bodies with emissive tips
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x171030, metalness: 0.35, roughness: 0.4, flatShading: true,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0x241548, emissive: 0x8a3cff, emissiveIntensity: 1.1,
      metalness: 0.2, roughness: 0.35, flatShading: true,
    });
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const h = 1.6 + Math.random() * 3.4;
      const rad = 0.4 + Math.random() * 0.55;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 5), bodyMat);
      const a = Math.random() * Math.PI * 2;
      const d = i === 0 ? 0 : 0.5 + Math.random() * 1.1;
      shard.position.set(Math.cos(a) * d, h / 2 - 0.2, Math.sin(a) * d);
      shard.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI, (Math.random() - 0.5) * 0.5);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.45, h * 0.4, 5), tipMat);
      tip.position.y = h * 0.32;
      shard.add(tip);
      g.add(shard);
    }
    // floating shard (animated)
    const floatShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), tipMat);
    floatShard.position.set(0.9, 3.4, 0.6);
    animated.push({ kind: 'shard', obj: floatShard, baseY: 3.4, phase: Math.random() * 6 });
    g.add(floatShard);
    return { mesh: g, radius: 2.0, animated };
  }

  // crate
  const s = 2.6;
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x141c2c, metalness: 0.6, roughness: 0.5 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
  box.position.y = s / 2;
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(s * 1.001, s * 1.001, s * 1.001)),
    new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 })
  );
  edges.position.y = s / 2;
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(s * 0.5, s * 0.34, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x0a0a12, emissive: 0xffb020, emissiveIntensity: 1.4 })
  );
  panel.position.set(0, s * 0.55, s / 2 + 0.02);
  const panel2 = panel.clone();
  panel2.position.set(0, s * 0.55, -s / 2 - 0.02);
  g.add(box, edges, panel, panel2);
  return { mesh: g, radius: s * 0.72, animated };
}

// ---------- main build ----------
export function buildWorld(scene) {
  const obstacles = [];
  const animated = [];

  // --- floor ---
  const floorTex = makeFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 30, H + 30),
    new THREE.MeshStandardMaterial({
      map: floorTex, emissive: 0x0a89aa, emissiveIntensity: 0.22, emissiveMap: floorTex,
      metalness: 0.5, roughness: 0.62,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // --- boundary force-field walls + top rails ---
  const wallTex = makeWallTexture();
  const wallMat = new THREE.MeshBasicMaterial({
    map: wallTex, transparent: true, opacity: 0.65, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const wallH = 2.8;
  const mkWall = (w, x, z, rotY) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, wallH), wallMat);
    m.position.set(x, wallH / 2, z);
    m.rotation.y = rotY;
    m.renderOrder = 2;
    scene.add(m);
  };
  mkWall(W, 0, -H / 2, 0);
  mkWall(W, 0, H / 2, 0);
  mkWall(H, -W / 2, 0, Math.PI / 2);
  mkWall(H, W / 2, 0, Math.PI / 2);

  // glowing rails along the top edges
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a12, emissive: 0x22d3ee, emissiveIntensity: 1.8,
  });
  const railGeoX = new THREE.BoxGeometry(W + 0.3, 0.09, 0.09);
  const railGeoZ = new THREE.BoxGeometry(0.09, 0.09, H + 0.3);
  for (const z of [-H / 2, H / 2]) {
    const r = new THREE.Mesh(railGeoX, railMat);
    r.position.set(0, wallH, z);
    scene.add(r);
  }
  for (const x of [-W / 2, W / 2]) {
    const r = new THREE.Mesh(railGeoZ, railMat);
    r.position.set(x, wallH, 0);
    scene.add(r);
  }

  // --- corner beacons ---
  const beaconTips = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = sx * (W / 2 - 1.2), pz = sz * (H / 2 - 1.2);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, 3.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x101828, metalness: 0.7, roughness: 0.4 })
    );
    post.position.set(px, 1.7, pz);
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a12, emissive: 0xff3399, emissiveIntensity: 2.4,
    });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), tipMat);
    tip.position.set(px, 3.55, pz);
    beaconTips.push(tipMat);
    scene.add(post, tip);
  }

  // --- center emblem rings ---
  const emblemMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a12, emissive: 0x22d3ee, emissiveIntensity: 1.0, roughness: 0.5,
  });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.05, 8, 64), emblemMat);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 0.06;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.035, 8, 72), emblemMat);
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = 0.06;
  scene.add(ring1, ring2);

  // --- nebula sprites (atmosphere) ---
  const glowTex = makeGlowTexture();
  const nebulae = [
    { color: 0x5533ff, x: -95, y: 14, z: -75, scale: 110, opacity: 0.14 },
    { color: 0x0088ff, x: 100, y: 10, z: 60, scale: 95, opacity: 0.12 },
    { color: 0xff2288, x: 70, y: 18, z: -105, scale: 85, opacity: 0.09 },
  ];
  for (const nb of nebulae) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: nb.color, transparent: true, opacity: nb.opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.position.set(nb.x, nb.y, nb.z);
    sp.scale.setScalar(nb.scale);
    scene.add(sp);
  }

  // --- drifting dust ---
  const DUST = 240;
  const dustPos = new Float32Array(DUST * 3);
  const dustVel = new Float32Array(DUST * 2);
  for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * W;
    dustPos[i * 3 + 1] = 0.3 + Math.random() * 7;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * H;
    dustVel[i * 2] = (Math.random() - 0.5) * 0.5;
    dustVel[i * 2 + 1] = -(0.08 + Math.random() * 0.22);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0x66ddee, size: 0.09, transparent: true, opacity: 0.45,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // --- lighting ---
  scene.add(new THREE.HemisphereLight(0x2a3560, 0x0a0d18, 0.85));
  const key = new THREE.DirectionalLight(0xbfd8ff, 2.0);
  key.position.set(20, 34, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -45; key.shadow.camera.right = 45;
  key.shadow.camera.top = 45; key.shadow.camera.bottom = -45;
  key.shadow.camera.far = 120;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff2d95, 0.8);
  rim.position.set(-24, 16, -20);
  scene.add(rim);
  const fill = new THREE.PointLight(0x2244ff, 30, 90, 2);
  fill.position.set(0, 14, 0);
  scene.add(fill);

  // --- obstacles ---
  for (const o of CFG.obstacles) {
    const b = buildObstacle(o.type);
    b.mesh.position.set(o.x, 0, o.z);
    b.mesh.rotation.y = Math.random() * Math.PI * 2;
    scene.add(b.mesh);
    obstacles.push({ mesh: b.mesh, radius: b.radius, x: o.x, z: o.z });
    animated.push(...b.animated);
  }

  // --- per-frame animation ---
  function animate(t, dt) {
    // pillar rings & crystal shards
    for (const a of animated) {
      if (a.kind === 'ring') {
        a.obj.rotation.z = t * 0.8;
        a.obj.position.y = a.baseY + Math.sin(t * 1.3) * 0.35;
      } else if (a.kind === 'shard') {
        a.obj.position.y = a.baseY + Math.sin(t * 1.6 + a.phase) * 0.4;
        a.obj.rotation.y = t * 1.2 + a.phase;
        a.obj.rotation.x = t * 0.7;
      }
    }
    // emblem pulse
    emblemMat.emissiveIntensity = 0.8 + 0.45 * Math.sin(t * 2.1);
    // beacon pulse
    const bp = 1.6 + 1.2 * Math.sin(t * 3.2);
    for (const m of beaconTips) m.emissiveIntensity = bp;
    // dust drift
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST; i++) {
      arr[i * 3] += dustVel[i * 2] * dt;
      arr[i * 3 + 1] += dustVel[i * 2 + 1] * dt;
      if (arr[i * 3 + 1] < 0.2) arr[i * 3 + 1] = 7.5;
      if (arr[i * 3] > W / 2) arr[i * 3] -= W;
      if (arr[i * 3] < -W / 2) arr[i * 3] += W;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  return { obstacles, animate };
}