// main.js — game state, fixed-timestep loop, rendering orchestration,
// keyboard/mouse actions (scan, sample, sell, shop), storms, win/lose.
'use strict';

import { RNG, hashSeed } from './random.js';
import { Terrain, WORLD_WIDTH } from './terrain.js';
import { Sites } from './sites.js';
import { Rover } from './rover.js';
import { HUD } from './hud.js';
import { AudioSys } from './audio.js';
import { Input } from './input.js';
import { applyShot, runSelftest } from './shots.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const BASE_SCANNER_RANGE = 230;
const SAMPLE_RANGE = 95;
const SAMPLE_TIME = 1.6; // seconds of holding F to take a sample

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} seed
   */
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.seed = seed;
    this.rng = new RNG(seed);
    this.terrain = new Terrain(this.rng);
    this.sites = new Sites(this.rng, (x) => this.terrain.heightAt(x));
    this.rover = new Rover(
      (x) => this.terrain.heightAt(x),
      (x) => this.terrain.angleAt(x));
    this.hud = new HUD();
    this.audio = new AudioSys();
    this.input = new Input();
    this.input.attach(canvas);

    this.mode = 'title'; // title | playing | paused | won | lost
    this.time = 0;
    this.camX = 0;
    this.credits = 0;
    this.battery = 100;
    this.batteryMax = 100;
    this.cargo = 0;
    this.cargoMax = 6;
    this.cargoValue = 0;
    this.soldCount = 0;
    this.upgrades = { battery: 0, wheels: 0, scanner: 0, shield: 0 };
    this.storm = 0;          // 0..1 current intensity
    this.stormTarget = 0;
    this.stormTimer = 26;    // seconds until next storm starts
    this.stormLength = 0;
    this.nearBase = false;
    this.nearBeacon = false;
    this.samplingTarget = null;
    this.objective = 'Drive east — find the 8 landmarks (E to scan)';
    this.shotMode = false;
    this.warnedLowBattery = false;
    this.warnedLowHull = false;
    this.frame = 0;

    this.hud.addLog('DUSTFALL survey rover online. Kepler-442b.', 'info');
    this.hud.addLog('Landing base behind you. The desert is ahead.', 'info');
    this.hud.addLog('Objective: survey all 8 landmarks.', 'info');
  }

  get scannerRange() {
    return BASE_SCANNER_RANGE * (this.upgrades.scanner ? 1.6 : 1);
  }

  get grip() {
    return this.upgrades.wheels ? 1.35 : 1;
  }

  get found() {
    return this.sites.discoveredCount();
  }

  get sampled() {
    return this.sites.sampledCount();
  }

  reset() {
    const seed = this.seed;
    this.rng = new RNG(seed);
    this.terrain = new Terrain(this.rng);
    this.sites = new Sites(this.rng, (x) => this.terrain.heightAt(x));
    this.rover = new Rover(
      (x) => this.terrain.heightAt(x),
      (x) => this.terrain.angleAt(x));
    this.mode = 'playing';
    this.time = 0;
    this.camX = 0;
    this.credits = 0;
    this.battery = 100;
    this.batteryMax = 100;
    this.cargo = 0;
    this.cargoMax = 6;
    this.cargoValue = 0;
    this.soldCount = 0;
    this.upgrades = { battery: 0, wheels: 0, scanner: 0, shield: 0 };
    this.storm = 0;
    this.stormTarget = 0;
    this.stormTimer = 26;
    this.stormLength = 0;
    this.nearBase = false;
    this.nearBeacon = false;
    this.samplingTarget = null;
    this.objective = 'Drive east — find the 8 landmarks (E to scan)';
    this.warnedLowBattery = false;
    this.warnedLowHull = false;
    this.hud.log = [];
    this.hud.addLog('Survey restarted. Fresh battery, empty hold.', 'info');
    this.hud.addLog('Objective: survey all 8 landmarks.', 'info');
  }

  start() {
    this.mode = 'playing';
    this.audio.ensure();
    this.hud.addLog('Rover rolling. Good hunting, surveyor.', 'good');
  }

  // ------------------------------------------------------------- actions

  doScan() {
    if (this.mode !== 'playing') return;
    const target = this.sites.nearestScannable(this.rover.x, this.scannerRange);
    if (!target) {
      this.hud.addLog('Scanner sweep: nothing but dust in range.', 'warn');
      this.battery = Math.max(0, this.battery - 1);
      return;
    }
    target.discovered = true;
    target.scanPulse = 1;
    this.battery = Math.max(0, this.battery - 2);
    this.audio.scan();
    this.hud.addLog('◆ SCANNED: ' + target.name + ' — ' + target.value + ' CR sample', 'good');
    this.hud.addLog(target.flavor, 'info');
    this.hud.showToast('DISCOVERED: ' + target.name.toUpperCase());
    this.objective = this.found >= 8
      ? 'All landmarks found — sample them all! [F]'
      : 'Survey ' + this.found + '/8 — keep driving east';
  }

  /** Hold-to-sample: called every frame while F (or mouse) is held. */
  doSample(dt) {
    if (this.mode !== 'playing') return;
    const target = this.sites.nearestSampleable(this.rover.x, SAMPLE_RANGE);
    if (!target) {
      this.samplingTarget = null;
      this.rover.sampling = 0;
      return;
    }
    if (this.cargo >= this.cargoMax) {
      if (this.samplingTarget !== target) {
        this.hud.addLog('Cargo hold FULL — sell at base [B] first.', 'warn');
        this.audio.warn();
      }
      this.samplingTarget = target;
      this.rover.sampling = 0;
      return;
    }
    if (this.samplingTarget !== target) {
      this.samplingTarget = target;
      this.rover.sampling = 0;
    }
    this.rover.sampling += dt / SAMPLE_TIME;
    this.battery = Math.max(0, this.battery - dt * 1.2);
    if (this.rover.sampling >= 1) {
      this.rover.sampling = 0;
      this.samplingTarget = null;
      if (target.sampled !== undefined) {
        target.sampled = true; // landmark
        this.hud.addLog('✓ SAMPLED ' + target.name + ' +' + target.value + ' CR cargo', 'good');
      } else {
        target.taken = true; // vein
        this.hud.addLog('✓ Collected ' + target.name + ' +' + target.value + ' CR', 'good');
      }
      this.cargo += 1;
      this.cargoValue += target.value;
      this.audio.collect();
      if (this.sampled >= 8) this.win();
    }
  }

  doSell() {
    if (this.mode !== 'playing') return;
    if (!this.nearBase) {
      this.hud.addLog('Sell only at the landing base. Drive home!', 'warn');
      return;
    }
    if (this.cargo === 0) {
      this.hud.addLog('Cargo hold is empty — nothing to sell.', 'warn');
      return;
    }
    this.credits += this.cargoValue;
    this.soldCount += this.cargo;
    this.hud.addLog('Sold ' + this.cargo + ' samples for ' + this.cargoValue + ' CR.', 'good');
    this.audio.sell();
    this.hud.showToast('+' + this.cargoValue + ' CR — CARGO SOLD');
    this.cargo = 0;
    this.cargoValue = 0;
  }

  buyUpgrade(key) {
    const defs = {
      Digit1: { field: 'battery', cost: 60, label: 'BIG BATTERY' },
      Digit2: { field: 'wheels', cost: 50, label: 'GRIP WHEELS' },
      Digit3: { field: 'scanner', cost: 70, label: 'LONG-RANGE SCANNER' },
      Digit4: { field: 'shield', cost: 80, label: 'STORM SHIELD' },
    };
    const def = defs[key];
    if (!def) return;
    if (this.upgrades[def.field] > 0) {
      this.hud.addLog(def.label + ' already installed.', 'warn');
      return;
    }
    if (this.credits < def.cost) {
      this.hud.addLog('Not enough credits for ' + def.label + ' (' + def.cost + ' CR).', 'bad');
      this.audio.warn();
      return;
    }
    this.credits -= def.cost;
    this.upgrades[def.field] = 1;
    if (def.field === 'battery') {
      this.batteryMax = 140;
      this.battery = Math.min(this.batteryMax, this.battery + 40);
    }
    this.hud.addLog('Installed ' + def.label + ' (-' + def.cost + ' CR).', 'good');
    this.audio.sell();
  }

  win() {
    this.mode = 'won';
    this.audio.win();
    this.hud.showToast('SURVEY COMPLETE!', 5);
  }

  lose(reason) {
    this.mode = 'lost';
    this.audio.warn();
    this.hud.addLog(reason, 'bad');
  }

  // ------------------------------------------------------------- update

  update(dt) {
    this.time += dt;
    this.frame += 1;
    this.hud.update(dt);
    for (const lm of this.sites.landmarks) {
      if (lm.scanPulse > 0) lm.scanPulse = Math.max(0, lm.scanPulse - dt * 0.5);
    }

    if (this.mode === 'title') {
      // Idle attract mode: slow camera drift over the base.
      this.camX = 40 + Math.sin(this.time * 0.05) * 30;
      if (this.input.justPressed('Enter') || this.input.mouseClicked) this.start();
      this.input.endFrame();
      return;
    }
    if (this.mode === 'paused') {
      if (this.input.justPressed('KeyP') || this.input.mouseClicked) this.mode = 'playing';
      this.input.endFrame();
      return;
    }
    if (this.mode === 'won' || this.mode === 'lost') {
      if (this.input.justPressed('KeyR')) this.reset();
      this.input.endFrame();
      return;
    }

    // --- playing ---
    // Proximity flags FIRST: actions below (sell B, shop U) read them on
    // the very same frame the rover arrives at base / a beacon.
    this.nearBase = Math.abs(this.rover.x - this.sites.baseX) < 120;
    this.nearBeacon = this.sites.beacons.some((b) => Math.abs(this.rover.x - b.x) < 90);

    const inp = this.input;
    if (inp.justPressed('KeyP')) { this.mode = 'paused'; inp.endFrame(); return; }
    if (inp.justPressed('KeyM')) {
      const on = this.audio.toggle();
      this.hud.addLog(on ? 'Sound on.' : 'Sound muted.', 'info');
    }
    if (inp.justPressed('KeyE')) this.doScan();
    if (inp.justPressed('KeyB')) this.doSell();
    if (inp.justPressed('KeyU') && this.nearBase) {
      this.hud.shopOpen = !this.hud.shopOpen;
      this.audio.ensure();
    }
    if (this.hud.shopOpen) {
      for (const k of ['Digit1', 'Digit2', 'Digit3', 'Digit4']) {
        if (inp.justPressed(k)) this.buyUpgrade(k);
      }
      if (inp.justPressed('Escape')) this.hud.shopOpen = false;
    }

    // Sampling: hold F, or hold mouse near a sampleable site.
    const wantSample = inp.held('KeyF') || inp.mouseDown;
    if (wantSample) this.doSample(dt);
    else { this.rover.sampling = 0; this.samplingTarget = null; }

    // Rover physics.
    const drive = this.hud.shopOpen ? 0 : inp.driveAxis();
    this.rover.update(dt, drive, this.grip, this.storm, this.time, (ev) => {
      if (ev === 'meteor-hit') {
        this.hud.addLog('☄ Meteor strike! Hull -12.', 'bad');
        this.audio.thud();
        this.hud.showToast('METEOR HIT!');
      } else if (ev === 'meteor-near') {
        this.hud.addLog('☄ Meteor impacted nearby — dust everywhere.', 'warn');
        this.audio.thud();
      } else if (ev === 'hard-landing') {
        this.hud.addLog('Hard landing! Hull took damage.', 'bad');
        this.audio.thud();
      }
    });

    // Aim the sampling arm at the mouse.
    const mouseWorldX = this.input.mouseX + this.camX;
    const mouseWorldY = this.input.mouseY;
    this.rover.aimAt(mouseWorldX, mouseWorldY);

    // Battery: driving drains, storm drains faster, beacons/base recharge.
    const speed = Math.abs(this.rover.vx);
    if (speed > 15) this.battery -= dt * 0.55;
    if (this.storm > 0.3) {
      this.battery -= dt * (this.upgrades.shield ? 1.1 : 2.4) * this.storm;
    }
    if (this.nearBeacon) this.battery = Math.min(this.batteryMax, this.battery + dt * 12);
    if (this.nearBase) this.battery = Math.min(this.batteryMax, this.battery + dt * 22);
    this.audio.setEngine(this.mode === 'playing' ? Math.min(1, speed / 200) : 0);

    // Low battery / hull warnings (once per threshold crossing).
    if (this.battery < 25 && !this.warnedLowBattery) {
      this.warnedLowBattery = true;
      this.hud.addLog('⚠ BATTERY LOW — reach base or a solar beacon!', 'bad');
      this.audio.warn();
    }
    if (this.battery > 40) this.warnedLowBattery = false;
    if (this.rover.hull < 30 && !this.warnedLowHull) {
      this.warnedLowHull = true;
      this.hud.addLog('⚠ HULL CRITICAL — avoid meteors and hard drops!', 'bad');
      this.audio.warn();
    }
    if (this.rover.hull > 50) this.warnedLowHull = false;

    // Storm cycle.
    this.stormTimer -= dt;
    if (this.stormTarget === 0 && this.stormTimer <= 0) {
      this.stormTarget = 1;
      this.stormLength = 16 + Math.random() * 8;
      this.hud.addLog('☄ DUST STORM ROLLING IN — hold on!', 'warn');
      this.audio.warn();
    }
    if (this.stormTarget === 1) {
      this.stormLength -= dt;
      if (this.stormLength <= 0) {
        this.stormTarget = 0;
        this.stormTimer = 30 + Math.random() * 25;
        this.hud.addLog('Storm passed. Skies clearing.', 'good');
      }
    }
    const stormRate = this.stormTarget === 1 ? dt / 4 : -dt / 6;
    this.storm = Math.max(0, Math.min(1, this.storm + stormRate));

    // Camera follows the rover.
    const targetCam = Math.max(0, Math.min(WORLD_WIDTH - VIEW_W, this.rover.x - VIEW_W * 0.42));
    this.camX += (targetCam - this.camX) * Math.min(1, dt * 4);

    // Win / lose checks.
    if (this.battery <= 0) {
      this.battery = 0;
      if (!this.nearBase && !this.nearBeacon) {
        this.lose('Battery died far from base. The rover sleeps under twin moons.');
      }
    }
    if (this.rover.hull <= 0) {
      this.rover.hull = 0;
      this.lose('Hull integrity reached zero out on the dust.');
    }

    this.input.endFrame();
  }

  // ------------------------------------------------------------- render

  render() {
    const ctx = this.ctx;
    const W = VIEW_W;
    const H = VIEW_H;
    const viewTop = 0;

    this.terrain.drawSky(ctx, this.camX, W, H, this.time, this.storm);
    this.terrain.drawRidges(ctx, this.camX, W, H);
    this.terrain.drawGround(ctx, this.camX, W, H, viewTop);
    this.sites.draw(ctx, this.camX, viewTop, this.time, this.scannerRange, this.rover.x);
    this.rover.draw(ctx, this.camX, viewTop, this.time);
    this.terrain.drawDust(ctx, this.camX, W, H, this.time, this.storm);

    // Storm overlay + HUD (not in title attract mode).
    if (this.mode !== 'title') {
      this.hud.drawStorm(ctx, W, H, this.storm);
      const state = {
        credits: this.credits,
        battery: this.battery,
        batteryMax: this.batteryMax,
        hull: this.rover.hull,
        cargo: this.cargo,
        cargoMax: this.cargoMax,
        cargoValue: this.cargoValue,
        found: this.found,
        objective: this.objective,
        nearBeacon: this.nearBeacon,
        storm: this.storm,
      };
      this.hud.drawTopBar(ctx, W, state);
      this.hud.drawLog(ctx, W, H);
      this.hud.drawHints(ctx, W, H, state);
      this.hud.drawProgress(ctx, W, H, this.rover.x, this.sites.landmarks,
        this.sites.beacons, this.sites.baseX, this.scannerRange);
      this.hud.drawToast(ctx, W, H);
      if (this.hud.shopOpen) this.hud.drawShop(ctx, W, H, state, this.upgrades);
    }

    if (this.mode === 'title') this.hud.drawTitle(ctx, W, H);
    if (this.mode === 'paused') this.hud.drawPause(ctx, W, H);
    if (this.mode === 'won' || this.mode === 'lost') {
      this.hud.drawEnd(ctx, W, H, this.mode === 'won', {
        found: this.found,
        soldCount: this.soldCount,
        credits: this.credits,
        hull: this.rover.hull,
      });
    }
  }
}

// ------------------------------------------------------------- bootstrap

export function boot() {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  const seed = seedParam !== null ? (parseInt(seedParam, 10) || 1) : 1;
  const canvas = document.getElementById('game');
  const game = new Game(canvas, seed);
  // Exposed for touch-control / debugging hooks (and automated tests).
  window.__dustfallGame = game;
  const statusEl = document.getElementById('status');

  const shot = params.get('shot');
  if (params.get('selftest') === '1') {
    const lines = runSelftest(game);
    const text = lines.join(' | ');
    document.title = text;
    if (statusEl) statusEl.textContent = text;
    game.render();
    return game;
  }

  if (shot) {
    game.shotMode = true;
    applyShot(game, shot);
    game.render();
    document.title = 'SHOT ' + shot + ' READY';
    if (statusEl) statusEl.textContent = 'SHOT ' + shot + ' READY';
    return game;
  }

  // Normal play: fixed-timestep loop.
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;
    let n = 0;
    while (acc >= STEP && n < 5) {
      game.update(STEP);
      acc -= STEP;
      n += 1;
    }
    game.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return game;
}

if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', boot);
}
