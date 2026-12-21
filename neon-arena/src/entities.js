// ============================================================
//  Entities — Ship class + toroidal wrap-ghost rendering
// ============================================================
import * as THREE from 'three';
import { CFG } from './config.js';
import { SHIP_BUILDERS } from './ships.js';

const W = CFG.arena.w, H = CFG.arena.h;

// shortest signed delta on a wrapping axis
export function wrapDelta(d, span) {
  if (d > span / 2) d -= span;
  if (d < -span / 2) d += span;
  return d;
}
export function wrapPos(p) {
  p.x = ((p.x + W / 2) % W + W) % W - W / 2;
  p.z = ((p.z + H / 2) % H + H) % H - H / 2;
  return p;
}

// ---------- WrapGhost: renders edge copies so wrapping looks continuous ----------
class WrapGhost {
  constructor(root, margin = 3.2) {
    this.root = root;
    this.margin = margin;
    this.ghosts = [];
    this.offsets = [
      new THREE.Vector3(W, 0, 0), new THREE.Vector3(-W, 0, 0),
      new THREE.Vector3(0, 0, H), new THREE.Vector3(0, 0, -H),
    ];
    for (let i = 0; i < 4; i++) {
      const g = root.clone(true);
      g.visible = false;
      g.traverse(o => { o.castShadow = false; }); // ghosts don't cast shadows (perf)
      root.parent.add(g);
      this.ghosts.push(g);
    }
    this.turret = root.getObjectByName('__turret');
    this.ghostTurrets = this.ghosts.map(g => g.getObjectByName('__turret'));
  }
  update() {
    const p = this.root.position;
    for (let i = 0; i < 4; i++) {
      const off = this.offsets[i];
      const show =
        (i === 0 && p.x > W / 2 - this.margin) ||
        (i === 1 && p.x < -W / 2 + this.margin) ||
        (i === 2 && p.z > H / 2 - this.margin) ||
        (i === 3 && p.z < -H / 2 + this.margin);
      const g = this.ghosts[i];
      g.visible = show;
      if (show) {
        g.position.set(p.x + off.x, p.y, p.z + off.z);
        g.quaternion.copy(this.root.quaternion);
        if (this.turret && this.ghostTurrets[i]) {
          this.ghostTurrets[i].rotation.y = this.turret.rotation.y;
        }
      }
    }
  }
  dispose() { for (const g of this.ghosts) g.parent && g.parent.remove(g); }
}

// tag the turret so ghosts can find it after cloning
export function tagTurret(shipBuilt) {
  if (shipBuilt.turret) shipBuilt.turret.name = '__turret';
  return shipBuilt;
}

// ---------- Ship ----------
let _id = 0;
export class Ship {
  constructor(scene, fx, builderName, opts = {}) {
    this.id = ++_id;
    this.built = tagTurret(SHIP_BUILDERS[builderName]());
    this.group = this.built.group;
    this.turret = this.built.turret;
    this.engineGlows = this.built.engineGlows;
    this.muzzle = this.built.muzzle;
    this.flames = this.built.flames || [];

    this.radius = opts.radius ?? this.built.radius;
    this.isPlayer = !!opts.isPlayer;
    this.type = builderName;
    this.color = opts.color ?? 0x18e0ff;

    this.pos = new THREE.Vector3(opts.x ?? 0, 0, opts.z ?? 0);
    wrapPos(this.pos);
    this.vel = new THREE.Vector3();
    this.heading = opts.heading ?? 0;
    this.aimAngle = this.heading;

    this.maxHp = opts.hp ?? 100;
    this.hp = this.maxHp;
    this.maxSpeed = opts.speed ?? CFG.player.speed;
    this.turnRate = opts.turn ?? CFG.player.turn;
    this.fireRate = opts.fireRate ?? CFG.player.fireRate;
    this.damage = opts.dmg ?? CFG.player.dmg;
    this.projSpeed = opts.projSpeed ?? CFG.player.projSpeed;
    this.boostMult = opts.boostMult ?? (CFG.player.boost ? CFG.player.boost / CFG.player.speed : 1.7);

    // controller inputs (set each frame by player or AI)
    this.moveX = 0; this.moveZ = 0;      // desired world-space move dir (-1..1)
    this.aimX = 0; this.aimZ = 0;        // world aim point
    this.firing = false;
    this.boost = false;

    this.fireCd = 0;
    this.dead = false;
    this.bank = 0;
    this.pitch = 0;
    this.hitFlash = 0;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.engineBase = this.engineGlows.map(e => e.material.emissiveIntensity);

    scene.add(this.group);
    this.group.position.copy(this.pos);
    this.group.rotation.order = 'YXZ'; // yaw, then pitch, then roll (ship frame)
    this.fx = fx;
    this.ghosts = new WrapGhost(this.group, this.radius + 2.2);
    this.trailAcc = 0;
  }

  get alive() { return !this.dead && this.hp > 0; }

  update(dt, scene) {
    if (this.dead) return;
    this.bobPhase += dt * 3;

    // --- steering: velocity steering toward desired move direction ---
    // Snappy arcade response: velocity is pulled toward the target vector
    // (input dir * max speed) with a fast time constant; stronger brake when
    // coasting so the ship stops crisply when keys are released.
    const ml = Math.hypot(this.moveX, this.moveZ);
    const boosting = this.boost && ml > 0.1;
    const maxSp = boosting ? this.maxSpeed * this.boostMult : this.maxSpeed;
    let desX = 0, desZ = 0;
    if (ml > 0.05) {
      desX = (this.moveX / ml) * maxSp;
      desZ = (this.moveZ / ml) * maxSp;
    }
    const resp = ml > 0.05 ? (boosting ? 5.0 : 6.5) : 3.8;
    const k = 1 - Math.exp(-resp * dt);
    this.vel.x += (desX - this.vel.x) * k;
    this.vel.z += (desZ - this.vel.z) * k;
    const sp = Math.hypot(this.vel.x, this.vel.z);

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    wrapPos(this.pos);

    // --- heading follows velocity (or aim when nearly still) ---
    let targetHeading = this.heading;
    if (sp > 1.5) targetHeading = Math.atan2(this.vel.x, this.vel.z);
    else if (this.isPlayer) targetHeading = this.aimAngle;
    this.heading = approachAngle(this.heading, targetHeading, this.turnRate * dt);

    // --- bank (roll) into turns + pitch under thrust ---
    const lat = this.vel.x * Math.cos(this.heading) - this.vel.z * Math.sin(this.heading);
    const targetBank = THREE.MathUtils.clamp((-lat / this.maxSpeed) * 0.7, -0.75, 0.75);
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 7);
    const targetPitch = ml > 0.05 ? (boosting ? -0.11 : -0.06) : 0;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 5);

    // --- turret aim ---
    const adx = wrapDelta(this.aimX - this.pos.x, W);
    const adz = wrapDelta(this.aimZ - this.pos.z, H);
    this.aimAngle = Math.atan2(adx, adz);
    if (this.turret) {
      this.turret.rotation.y = wrapDelta(this.aimAngle - this.heading, Math.PI * 2);
    }

    // --- firing ---
    this.fireCd -= dt;
    if (this.firing && this.fireCd <= 0 && this.alive) {
      this.shoot();
      this.fireCd = this.fireRate;
    }

    // --- engine glow pulse + trail ---
    const throttle = Math.min(1, sp / this.maxSpeed);
    this.engineGlows.forEach((e, i) => {
      const base = this.engineBase[i];
      e.material.emissiveIntensity = base * (0.5 + throttle * 1.4 + (boosting ? 1.2 : 0)) *
        (0.9 + 0.1 * Math.sin(this.bobPhase * 6 + i));
    });
    if (throttle > 0.15) {
      this.trailAcc += dt * (boosting ? 90 : 45) * throttle;
      while (this.trailAcc >= 1) {
        this.trailAcc -= 1;
        this.emitEngineTrail(boosting);
      }
    }
    // --- engine flames scale with throttle ---
    const flamePow = throttle * (boosting ? 2.0 : 1.0);
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      const flick = 0.82 + 0.18 * Math.sin(this.bobPhase * 6 + i * 2.7);
      f.scale.y = Math.max(0.001, flamePow * flick);
      f.material.opacity = Math.min(0.85, flamePow * 0.55);
      f.visible = flamePow > 0.06;
    }

    // --- hit flash decay ---
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

    // --- apply to mesh (hover bob + bank + pitch) ---
    this.group.position.set(this.pos.x, 0.9 + Math.sin(this.bobPhase) * 0.12, this.pos.z);
    this.group.rotation.set(this.pitch, this.heading, this.bank);
    this.ghosts.update();
  }

  emitEngineTrail(boosting) {
    // emit from each engine pod, backwards relative to heading
    const back = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(-1);
    const col = new THREE.Color(this.color);
    for (const side of [-1, 1]) {
      const ox = Math.cos(this.heading) * side * (this.radius * 0.6);
      const oz = -Math.sin(this.heading) * side * (this.radius * 0.6);
      this.fx.particles.spawn(
        this.pos.x + ox + back.x * this.radius, 0.7, this.pos.z + oz + back.z * this.radius,
        {
          dir: back, spread: boosting ? 0.9 : 0.4,
          speed: boosting ? 14 : 7,
          color: boosting ? new THREE.Color(0xffffff).lerp(col, 0.4) : col,
          size: boosting ? 0.55 : 0.38,
          life: boosting ? 0.5 : 0.35,
        }
      );
    }
  }

  shoot() {
    const dir = new THREE.Vector3(Math.sin(this.aimAngle), 0, Math.cos(this.aimAngle));
    const m = new THREE.Vector3();
    this.muzzle.getWorldPosition(m);
    // account for wrap: muzzle world pos may differ from logical pos near edges —
    // recompute muzzle offset logically instead:
    const mz = new THREE.Vector3(
      this.pos.x + dir.x * this.radius * 1.3,
      0.8,
      this.pos.z + dir.z * this.radius * 1.3
    );
    this.fx.tracers.fire(mz, dir, this.projSpeed, this.color, this.damage, this.isPlayer, this.isPlayer ? 0.3 : 0.42);
    this.fx.flashLights.flash(mz.x, 0.8, mz.z, this.color, this.isPlayer ? 30 : 22, 0.09);
    this.fx.particles.burst(mz.x, 0.8, mz.z, this.isPlayer ? 6 : 4, {
      dir, spread: 0.8, speed: 16, color: new THREE.Color(this.color).lerp(new THREE.Color(0xffffff), 0.5),
      size: 0.4, life: 0.18,
    });
    // recoil
    this.vel.x -= dir.x * 2.2;
    this.vel.z -= dir.z * 2.2;
    if (this.isPlayer) this.fx.shake(0.12);
  }

  takeDamage(dmg, fromX, fromZ) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.hitFlash = 1;
    // sparks at impact
    const col = new THREE.Color(0xffcc66);
    this.fx.particles.burst(this.pos.x, 0.9, this.pos.z, 8, {
      speed: 10, color: col, size: 0.35, life: 0.3, up: 0.5,
    });
    if (this.hp <= 0) { this.die(); return true; }
    return false;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.group.visible = false;
    this.ghosts.dispose();
    // big explosion
    const col = new THREE.Color(this.color);
    this.fx.particles.burst(this.pos.x, 1, this.pos.z, 46, {
      speed: 22, color: col, size: 0.8, life: 0.9, up: 0.8, gravity: 14,
    });
    this.fx.particles.burst(this.pos.x, 1, this.pos.z, 30, {
      speed: 14, color: new THREE.Color(0xffaa33), size: 0.6, life: 0.7, up: 0.6, gravity: 10,
    });
    this.fx.shockwaves.spawn(this.pos.x, 0, this.pos.z, this.color, 10, 0.6);
    this.fx.flashLights.flash(this.pos.x, 1.5, this.pos.z, 0xffaa55, 90, 0.3);
    this.fx.shake(this.isPlayer ? 1.2 : 0.5);
  }

  dispose(scene) {
    scene.remove(this.group);
    this.ghosts.dispose();
  }
}

function approachAngle(cur, target, maxStep) {
  let d = wrapDelta(target - cur, Math.PI * 2);
  if (Math.abs(d) <= maxStep) return target;
  return cur + Math.sign(d) * maxStep;
}