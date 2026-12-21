// ============================================================
//  Ship preview — 3D showcase for the ship-select screen.
//  Renders the selected ship rotating on a holo pedestal in its
//  own small WebGL context (with bloom), fully independent of the
//  game scene. start()/stop() tie rendering to menu visibility.
// ============================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SHIP_BUILDERS } from './ships.js';

const BG = 0x060a16;

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function disposeObject(root) {
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
    }
  });
}

export class ShipPreview {
  constructor(container) {
    this.container = container;
    this.running = false;
    this._raf = 0;
    this._t = 0;
    this.built = null;
    this.shipInner = null;
    this.engineBase = [];

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.insertBefore(this.renderer.domElement, container.firstChild);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG);
    this.scene.fog = new THREE.Fog(BG, 13, 28);

    this.camera = new THREE.PerspectiveCamera(38, 2, 0.1, 60);
    this.camera.position.set(0, 2.35, 9.6);
    this.camera.lookAt(0, 0.15, 0);

    // --- lighting rig ---
    this.scene.add(new THREE.AmbientLight(0x91a7cc, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4.5, 6, 5.5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x3355ff, 0.8);
    rim.position.set(-5, 2.5, -4.5);
    this.scene.add(rim);
    this.accentLight = new THREE.PointLight(0x18e0ff, 26, 14, 2);
    this.accentLight.position.set(0, -1.2, 2.6);
    this.scene.add(this.accentLight);

    // --- holo pedestal ---
    this.glowTex = makeGlowTexture();
    this.disc = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 48),
      new THREE.MeshBasicMaterial({
        map: this.glowTex, color: 0x18e0ff, transparent: true, opacity: 0.45,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.disc.rotation.x = -Math.PI / 2;
    this.disc.position.y = -1.62;
    this.scene.add(this.disc);

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.7, 0.035, 10, 72),
      new THREE.MeshBasicMaterial({ color: 0x18e0ff, transparent: true, opacity: 0.85 })
    );
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = -1.6;
    this.scene.add(this.ring);

    this.ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(3.25, 0.02, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0x18e0ff, transparent: true, opacity: 0.28 })
    );
    this.ring2.rotation.x = Math.PI / 2;
    this.ring2.position.y = -1.6;
    this.scene.add(this.ring2);

    // --- ship holder (rotates + bobs) ---
    this.holder = new THREE.Group();
    this.scene.add(this.holder);

    // --- bloom composer (falls back to plain rendering if unavailable) ---
    this.composer = null;
    try {
      const s = this.sizeNow();
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(s.w, s.h), 0.85, 0.55, 0.35);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch (e) {
      this.composer = null;
    }

    // keep the drawing buffer in sync with the container size
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => { if (this.running) this.resize(); });
      this._ro.observe(container);
    }
  }

  sizeNow() {
    return {
      w: Math.max(2, this.container.clientWidth || 480),
      h: Math.max(2, this.container.clientHeight || 252),
    };
  }

  resize() {
    const { w, h } = this.sizeNow();
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Swap in a ship. builderName: 'player' | 'runner' | 'tank' | 'grunt'.
  // colorHex: accent color (number). label: ship name shown under the preview.
  setShip(builderName, colorHex, label) {
    const builder = SHIP_BUILDERS[builderName];
    if (!builder) return;

    if (this.shipInner) {
      this.holder.remove(this.shipInner);
      disposeObject(this.shipInner);
      this.shipInner = null;
      this.built = null;
    }

    const built = builder();
    this.built = built;
    this.shipInner = built.group;
    this.holder.add(this.shipInner);

    // normalize size so every ship presents at a comparable scale
    const box = new THREE.Box3().setFromObject(this.shipInner);
    const size = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const s = 4.6 / Math.max(size.x, size.y, size.z, 0.001);
    this.shipInner.scale.setScalar(s);
    this.shipInner.position.set(-center.x * s, -center.y * s + 0.25, -center.z * s);

    // engines visibly lit while idling
    for (const f of built.flames) { f.visible = true; f.scale.y = 0.85; f.material.opacity = 0.3; }
    this.engineBase = built.engineGlows.map(e => e.material.emissiveIntensity);

    // accent theming
    const accent = new THREE.Color(colorHex);
    this.accentLight.color.copy(accent);
    this.ring.material.color.copy(accent);
    this.ring2.material.color.copy(accent);
    this.disc.material.color.copy(accent);

    const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
    this.container.style.setProperty('--pv-accent', hexStr);
    const labelEl = this.container.querySelector('#preview-label');
    if (labelEl && label) labelEl.textContent = label;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    let last = performance.now();
    const frame = (now) => {
      if (!this.running) return;
      this._raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.animate(dt);
      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    };
    this._raf = requestAnimationFrame(frame);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  animate(dt) {
    this._t += dt;
    const t = this._t;

    if (this.holder) {
      this.holder.rotation.y = t * 0.5 + 0.65;
      this.holder.position.y = Math.sin(t * 1.15) * 0.12;
    }
    if (this.built) {
      // turret idle scan
      this.built.turret.rotation.y = Math.sin(t * 0.55) * 0.45;
      // engine flames flicker at a low idle
      this.built.flames.forEach((f, i) => {
        const fl = 0.82 + 0.18 * Math.sin(t * 12 + i * 2.7);
        f.scale.y = Math.max(0.001, 0.34 * fl);
        f.material.opacity = Math.min(0.85, 0.34 * fl * 0.55 + 0.08);
      });
      this.built.engineGlows.forEach((e, i) => {
        e.material.emissiveIntensity = this.engineBase[i] * (0.75 + 0.25 * Math.sin(t * 8 + i * 1.3));
      });
    }
    // pedestal pulse
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.2);
    this.ring.material.opacity = 0.55 + 0.3 * pulse;
    this.disc.material.opacity = 0.32 + 0.14 * pulse;
  }
}