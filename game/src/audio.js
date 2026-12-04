// audio.js — tiny synthesized sound effects via WebAudio.
// No audio files, no network: every sound is an oscillator envelope.
'use strict';

export class AudioSys {
  constructor() {
    /** @type {AudioContext|null} */
    this.ctx = null;
    this.enabled = true;
    this.master = 0.25;
    // Engine hum nodes, created lazily on first user gesture.
    this.engineOsc = null;
    this.engineGain = null;
  }

  /** Must be called from a user gesture at least once. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 42;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 220;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filt);
      filt.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    } catch (e) {
      this.ctx = null;
    }
  }

  /** Engine hum follows throttle 0..1. */
  setEngine(throttle) {
    if (!this.ctx || !this.engineGain || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(
      this.enabled ? throttle * 0.05 : 0, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(42 + throttle * 55, t, 0.1);
  }

  /**
   * Play a short beep.
   * @param {number} freqHz
   * @param {number} durSec
   * @param {string} [type='sine']
   * @param {number} [vol=0.2]
   */
  beep(freqHz, durSec, type, vol) {
    if (!this.ctx || !this.enabled) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqHz, t);
      g.gain.setValueAtTime(vol || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + durSec);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + durSec + 0.02);
    } catch (e) { /* audio is cosmetic; never crash the game */ }
  }

  /** Two-note rising chirp: a successful scan. */
  scan() {
    this.beep(660, 0.09, 'sine', 0.18);
    setTimeout(() => this.beep(990, 0.12, 'sine', 0.18), 90);
  }

  /** Chunky clunk: a sample collected. */
  collect() {
    this.beep(320, 0.08, 'square', 0.12);
    setTimeout(() => this.beep(520, 0.14, 'square', 0.12), 70);
  }

  /** Cash-register-ish arpeggio: cargo sold. */
  sell() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.beep(f, 0.1, 'triangle', 0.18), i * 70));
  }

  /** Low warning buzz: hull or battery danger. */
  warn() {
    this.beep(140, 0.25, 'sawtooth', 0.15);
  }

  /** Deep thud: meteor impact. */
  thud() {
    this.beep(70, 0.3, 'sine', 0.3);
    this.beep(48, 0.35, 'triangle', 0.25);
  }

  /** Bright fanfare: survey complete. */
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      setTimeout(() => this.beep(f, 0.22, 'triangle', 0.2), i * 110));
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.setEngine(0);
    return this.enabled;
  }
}
