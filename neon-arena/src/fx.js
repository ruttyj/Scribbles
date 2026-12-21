// ============================================================
//  FX — GPU particle pool, tracers, shockwaves, muzzle flashes
// ============================================================
import * as THREE from 'three';

// ---------- Particle pool (single Points object, CPU-updated) ----------
export class ParticleSystem {
  constructor(scene, max = 4000) {
    this.max = max;
    this.count = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.life = new Float32Array(max);   // remaining
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: {},
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (220.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          float a = smoothstep(0.5, 0.0, d);
          a *= a;
          gl_FragColor = vec4(vColor * 1.6, a);
        }`,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
    this.geo = geo;
  }

  spawn(x, y, z, opts = {}) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    const sp = opts.speed ?? 8;
    const dir = opts.dir ?? null;
    let vx, vy, vz;
    if (dir) {
      const spread = opts.spread ?? 0.5;
      vx = dir.x + (Math.random() - 0.5) * spread;
      vy = dir.y + (Math.random() - 0.5) * spread;
      vz = dir.z + (Math.random() - 0.5) * spread;
    } else {
      const th = Math.random() * Math.PI * 2;
      const ph = (Math.random() - 0.5) * Math.PI;
      vx = Math.cos(th) * Math.cos(ph);
      vy = Math.sin(ph) * 0.4 + (opts.up ?? 0);
      vz = Math.sin(th) * Math.cos(ph);
    }
    const l = Math.hypot(vx, vy, vz) || 1;
    this.vel[i3] = (vx / l) * sp * (0.6 + Math.random() * 0.8);
    this.vel[i3 + 1] = (vy / l) * sp * (0.6 + Math.random() * 0.8);
    this.vel[i3 + 2] = (vz / l) * sp * (0.6 + Math.random() * 0.8);
    const c = opts.color ?? new THREE.Color(0x66ccff);
    this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.size[i] = opts.size ?? 0.5;
    this.life[i] = this.maxLife[i] = opts.life ?? 0.6;
    this.grav[i] = opts.gravity ?? 0;
  }

  burst(x, y, z, n, opts = {}) {
    for (let i = 0; i < n; i++) this.spawn(x, y, z, opts);
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // swap-remove
        const j = this.count - 1;
        if (i !== j) {
          for (const arr of [this.pos, this.vel, this.col]) {
            arr[i * 3] = arr[j * 3]; arr[i * 3 + 1] = arr[j * 3 + 1]; arr[i * 3 + 2] = arr[j * 3 + 2];
          }
          this.size[i] = this.size[j];
          this.life[i] = this.life[j];
          this.maxLife[i] = this.maxLife[j];
          this.grav[i] = this.grav[j];
        }
        this.count--;
        continue;
      }
      const i3 = i * 3;
      this.vel[i3 + 1] -= this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      // drag
      this.vel[i3] *= (1 - 1.6 * dt);
      this.vel[i3 + 2] *= (1 - 1.6 * dt);
      // fade by shrinking
      const t = this.life[i] / this.maxLife[i];
      this.size[i] = Math.max(0.01, this.size[i] * (0.92 + 0.08 * t));
      i++;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.setDrawRange(0, this.count);
  }
}

// ---------- Tracer bolts (pooled, glowing stretched sprites) ----------
export class TracerPool {
  constructor(scene, max = 200) {
    this.items = [];
    const geo = new THREE.SphereGeometry(0.16, 8, 8);
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.visible = false;
      m.scale.set(1, 1, 3.2);
      scene.add(m);
      this.items.push({ mesh: m, active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, owner: 0, dmg: 0, radius: 1.6 });
    }
  }

  fire(pos, dir, speed, color, dmg, fromPlayer, radius = 0.35) {
    const it = this.items.find(t => !t.active);
    if (!it) return null;
    it.active = true;
    it.pos.copy(pos);
    it.vel.copy(dir).multiplyScalar(speed);
    it.life = 2.2;
    it.owner = fromPlayer ? 1 : 0;
    it.dmg = dmg;
    it.radius = radius;
    it.mesh.visible = true;
    it.mesh.material.color.setHex(color);
    it.mesh.position.copy(pos);
    // orient along velocity
    it.mesh.lookAt(pos.clone().add(dir));
    return it;
  }

  update(dt, onWorldHit) {
    for (const it of this.items) {
      if (!it.active) continue;
      it.life -= dt;
      it.pos.addScaledVector(it.vel, dt);
      it.mesh.position.copy(it.pos);
      if (it.life <= 0) { it.active = false; it.mesh.visible = false; }
    }
  }

  release(it) { it.active = false; it.mesh.visible = false; }
}

// ---------- Shockwave rings (explosions) ----------
export class Shockwaves {
  constructor(scene, max = 12) {
    this.items = [];
    const geo = new THREE.RingGeometry(0.9, 1.0, 48);
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.items.push({ mesh: m, active: false, t: 0, dur: 0.6, maxR: 8 });
    }
  }

  spawn(x, y, z, color, maxR = 8, dur = 0.55) {
    const it = this.items.find(s => !s.active) || this.items[0];
    it.active = true; it.t = 0; it.dur = dur; it.maxR = maxR;
    it.mesh.visible = true;
    it.mesh.position.set(x, y + 0.15, z);
    it.mesh.material.color.setHex(color);
    it.mesh.scale.setScalar(0.5);
  }

  update(dt) {
    for (const it of this.items) {
      if (!it.active) continue;
      it.t += dt;
      const k = it.t / it.dur;
      if (k >= 1) { it.active = false; it.mesh.visible = false; continue; }
      const r = 0.5 + k * it.maxR;
      it.mesh.scale.setScalar(r);
      it.mesh.material.opacity = (1 - k) * 0.9;
    }
  }
}

// ---------- Muzzle flash light pool (few point lights, recycled) ----------
export class FlashLights {
  constructor(scene, n = 6) {
    this.items = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 18, 2);
      l.visible = false;
      scene.add(l);
      this.items.push({ light: l, t: 0, dur: 0.12, peak: 0 });
    }
  }

  flash(x, y, z, color, intensity = 40, dur = 0.1) {
    const it = this.items.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    it.light.position.set(x, y + 0.6, z);
    it.light.color.setHex(color);
    it.light.visible = true;
    it.t = 0; it.dur = dur; it.peak = intensity;
    it.light.intensity = intensity;
  }

  update(dt) {
    for (const it of this.items) {
      if (!it.light.visible) continue;
      it.t += dt;
      const k = it.t / it.dur;
      if (k >= 1) { it.light.visible = false; it.light.intensity = 0; continue; }
      it.light.intensity = it.peak * (1 - k);
    }
  }
}