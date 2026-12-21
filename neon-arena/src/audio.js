// ============================================================
//  Procedural audio — WebAudio, zero assets
// ============================================================
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._engineOsc = null;
    this._engineGain = null;
  }

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this._noiseBuf = this._makeNoise();
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  _makeNoise() {
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // --- one-shots -------------------------------------------------
  shoot(pitch = 1) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(880 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(160 * pitch, t + 0.12);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.15);
    // click layer
    const n = this._noiseSrc();
    const ng = this.ctx.createGain();
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'highpass'; nf.frequency.value = 2500;
    ng.gain.setValueAtTime(0.10, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    n.connect(nf); nf.connect(ng); ng.connect(this.master);
    n.start(t); n.stop(t + 0.06);
  }

  explosion(big = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const n = this._noiseSrc();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(big ? 900 : 1400, t);
    f.frequency.exponentialRampToValueAtTime(60, t + (big ? 0.9 : 0.5));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(big ? 0.55 : 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 1.0 : 0.55));
    n.connect(f); f.connect(g); g.connect(this.master);
    n.start(t); n.stop(t + (big ? 1.0 : 0.6));
    // sub thump
    const o = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(big ? 90 : 120, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    og.gain.setValueAtTime(big ? 0.5 : 0.3, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(og); og.connect(this.master);
    o.start(t); o.stop(t + 0.5);
  }

  hit() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(80, t + 0.08);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.1);
  }

  pickup() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const st = t + i * 0.06;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.14, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.18);
      o.connect(g); g.connect(this.master);
      o.start(st); o.stop(st + 0.2);
    });
  }

  wave() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [220, 330, 440].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const st = t + i * 0.12;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.12, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.5);
      o.connect(g); g.connect(this.master);
      o.start(st); o.stop(st + 0.55);
    });
  }

  // --- engine hum (continuous, pitch follows speed) --------------
  startEngine() {
    if (!this.ctx || this._engineOsc) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.value = 55;
    f.type = 'lowpass'; f.frequency.value = 300;
    g.gain.value = 0.0;
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start();
    this._engineOsc = o; this._engineGain = g; this._engineFilter = f;
  }

  setEngine(speed01, boosting) {
    if (!this._engineOsc) return;
    const t = this.ctx.currentTime;
    this._engineOsc.frequency.setTargetAtTime(50 + speed01 * 90 + (boosting ? 40 : 0), t, 0.08);
    this._engineFilter.frequency.setTargetAtTime(240 + speed01 * 900, t, 0.08);
    this._engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.035 + speed01 * 0.05, t, 0.1);
  }

  stopEngine() {
    if (this._engineOsc) { try { this._engineOsc.stop(); } catch (e) {} this._engineOsc = null; }
  }

  _noiseSrc() {
    const s = this.ctx.createBufferSource();
    s.buffer = this._noiseBuf;
    return s;
  }
}