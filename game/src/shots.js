// shots.js — deterministic screenshot presets (?shot=<name>&seed=1) and the
// scripted self-test (?selftest=1). Both drive the game through its own
// update/render code so screenshots and tests show the real game.
'use strict';

/**
 * Put the game into a fixed, rich, readable state for one screenshot.
 * Every preset is deterministic for a given seed: fixed rover position,
 * fixed camera, fixed time, fixed log lines, fixed storm level.
 * Cargo figures in each preset match the log lines exactly.
 * @param {import('./main.js').Game} game
 * @param {string} name title | drive | scan | storm
 */
export function applyShot(game, name) {
  game.mode = 'playing';
  game.time = 12.5; // fixed time: same twinkle, same beacon pulse every run
  const hud = game.hud;
  hud.log = [];
  // Hide the debug #status line so screenshots show only the game itself
  // (document.title still carries "SHOT <name> READY" for verification).
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.style.display = 'none';

  if (name === 'title') {
    game.mode = 'title';
    game.time = 8.0;
    game.camX = 40;
    game.rover.x = 220;
    game.rover.y = game.terrain.heightAt(220);
    game.rover.angle = game.terrain.angleAt(220);
    return;
  }

  if (name === 'drive') {
    // Mid-map: rover cresting a dune near the Crystal Spire Field with
    // the monolith behind and a vein ahead.
    const lm = game.sites.landmarks[1]; // Crystal Spire Field
    lm.discovered = true;
    lm.scanPulse = 0.7;
    game.sites.landmarks[0].discovered = true;
    game.sites.landmarks[0].sampled = true; // log says it was sampled
    game.rover.x = lm.x - 260;
    game.rover.y = game.terrain.heightAt(game.rover.x);
    game.rover.angle = game.terrain.angleAt(game.rover.x);
    game.rover.vx = 150;
    game.rover.flip = 1;
    game.credits = 120;
    game.battery = 82;
    game.cargo = 2;        // Monolith 90 + Ferrite Vein 12
    game.cargoValue = 102;
    game.objective = 'Survey 2/8 — keep driving east';
    hud.addLog('◆ SCANNED: Crystal Spire Field — 70 CR sample', 'good');
    hud.addLog('Spires hum at 440 Hz. The crystals grow toward the moons.', 'info');
    hud.addLog('✓ Collected Ferrite Vein +12 CR', 'good');
    hud.addLog('✓ SAMPLED Ancient Monolith +90 CR cargo', 'good');
    hud.addLog('Objective: survey all 8 landmarks.', 'info');
    game.camX = Math.max(0, game.rover.x - 1280 * 0.42);
    return;
  }

  if (name === 'scan') {
    // Parked at the Signal Spire, mid-scan: pulse ring + range visible.
    const lm = game.sites.landmarks[5]; // Signal Spire
    lm.discovered = true;
    lm.scanPulse = 0.9;
    game.sites.landmarks[2].discovered = true;
    game.sites.landmarks[2].sampled = true;
    game.sites.landmarks[3].discovered = true;
    game.sites.landmarks[3].sampled = true;
    game.rover.x = lm.x - 70;
    game.rover.y = game.terrain.heightAt(game.rover.x);
    game.rover.angle = game.terrain.angleAt(game.rover.x);
    game.rover.vx = 0;
    game.rover.flip = 1;
    game.rover.sampling = 0.55;
    game.rover.armAngle = -0.5;
    game.credits = 240;
    game.battery = 64;
    game.cargo = 3;        // Frozen Lake 60 + Crashed Probe 80 + Nodule 15
    game.cargoValue = 155;
    game.objective = 'Survey 3/8 — sample the Signal Spire! [F]';
    hud.addLog('◆ SCANNED: Signal Spire — 100 CR sample', 'good');
    hud.addLog('A spire broadcasting prime numbers on a loop.', 'info');
    hud.addLog('✓ Collected Titanium Nodule +15 CR', 'good');
    hud.addLog('✓ SAMPLED Frozen Lake +60 CR cargo', 'good');
    hud.addLog('✓ SAMPLED Crashed Probe +80 CR cargo', 'good');
    hud.addLog('Sampling… hold F to extract the core.', 'info');
    game.camX = Math.max(0, game.rover.x - 1280 * 0.42);
    return;
  }

  if (name === 'storm') {
    // Full dust storm near a solar beacon, meteor streaking in.
    const lm = game.sites.landmarks[4]; // Obsidian Mesa
    lm.discovered = true;
    game.sites.landmarks[0].discovered = true;
    game.sites.landmarks[1].discovered = true;
    game.sites.landmarks[1].sampled = true; // log says it was sampled
    game.rover.x = 1500; // at the first solar beacon
    game.rover.y = game.terrain.heightAt(game.rover.x);
    game.rover.angle = game.terrain.angleAt(game.rover.x);
    game.rover.vx = 0;
    game.rover.flip = 1;
    game.rover.meteors = [
      { x: game.rover.x + 180, y: 120, vx: -30, vy: 420 },
      { x: game.rover.x - 320, y: 40, vx: 20, vy: 460 },
    ];
    game.storm = 0.85;
    game.stormTarget = 1;
    game.nearBeacon = true;
    game.credits = 310;
    game.battery = 38;
    game.cargo = 2;        // Crystal Spire Field 70 + Helium Pocket 11
    game.cargoValue = 81;
    game.objective = 'Survey 3/8 — storm! Reach the beacon, hold on';
    hud.addLog('☄ DUST STORM ROLLING IN — hold on!', 'warn');
    hud.addLog('⚠ BATTERY LOW — reach base or a solar beacon!', 'bad');
    hud.addLog('◆ SCANNED: Obsidian Mesa — 75 CR sample', 'good');
    hud.addLog('Glass-smooth black rock. Something melted this mesa.', 'info');
    hud.addLog('✓ Collected Helium Pocket +11 CR', 'good');
    hud.addLog('✓ SAMPLED Crystal Spire Field +70 CR cargo', 'good');
    game.camX = Math.max(0, game.rover.x - 1280 * 0.42);
    return;
  }

  // Unknown shot name: fall back to drive.
  applyShot(game, 'drive');
}

/**
 * Scripted self-test using the game's own logic: drive, scan, sample,
 * storm drain, meteor hit, sell at base. Returns PASS/FAIL lines.
 * @param {import('./main.js').Game} game
 * @returns {string[]}
 */
export function runSelftest(game) {
  const lines = [];
  const ok = (name, cond) => lines.push((cond ? 'PASS' : 'FAIL') + ' ' + name);
  const STEP = 1 / 60;
  const step = (n, fn) => {
    for (let i = 0; i < n; i++) {
      if (fn) fn();
      game.update(STEP);
    }
  };

  /** Hold F near a landmark until that landmark is sampled (max 3 tries). */
  const sampleLandmark = (m) => {
    for (let attempt = 0; attempt < 3 && !m.sampled; attempt++) {
      if (game.cargo >= game.cargoMax) sellAtBase();
      m.discovered = true;
      game.rover.x = m.x - 40;
      game.rover.y = game.terrain.heightAt(game.rover.x);
      game.rover.vx = 0;
      game.rover.sampling = 0;
      game.input.press('KeyF');
      step(Math.ceil(1.8 / STEP));
      game.input.release('KeyF');
    }
  };

  /** Drive home (teleport = test setup) and sell the cargo. */
  const sellAtBase = () => {
    game.rover.x = game.sites.baseX;
    game.rover.y = game.terrain.heightAt(game.rover.x);
    game.rover.vx = 0;
    game.input.press('KeyB');
    step(2);
    game.input.release('KeyB');
  };

  game.mode = 'playing';
  game.time = 0;

  // 1. Drive right for 3 seconds — rover must move and battery must drain.
  const x0 = game.rover.x;
  const bat0 = game.battery;
  game.input.press('KeyD');
  step(180);
  game.input.release('KeyD');
  ok('drive-moves', game.rover.x > x0 + 100);
  ok('drive-drains-battery', game.battery < bat0);
  lines.push('drive x ' + Math.round(x0) + '->' + Math.round(game.rover.x)
    + ' battery ' + Math.round(bat0) + '->' + Math.round(game.battery));

  // 2. Teleport next to the first landmark (test setup, like a spawn) and scan.
  const lm = game.sites.landmarks[0];
  game.rover.x = lm.x - 40;
  game.rover.y = game.terrain.heightAt(game.rover.x);
  game.rover.vx = 0;
  const logBefore = game.hud.log.length;
  game.input.press('KeyE');
  step(2);
  game.input.release('KeyE');
  ok('scan-discovers', lm.discovered === true);
  ok('scan-logs', game.hud.log.length > logBefore);
  lines.push('scan landmark=' + lm.name + ' discovered=' + lm.discovered);

  // 3. Hold F to sample it — cargo and cargo value must rise.
  const cargoBefore = game.cargo;
  const valueBefore = game.cargoValue;
  game.input.press('KeyF');
  step(Math.ceil(1.8 / STEP));
  game.input.release('KeyF');
  ok('sample-fills-cargo', game.cargo === cargoBefore + 1);
  ok('sample-adds-value', game.cargoValue > valueBefore);
  lines.push('sample cargo ' + cargoBefore + '->' + game.cargo
    + ' value ' + valueBefore + '->' + game.cargoValue);

  // 4. Storm drain: 5 seconds at full storm must cost battery.
  const batStorm0 = game.battery;
  game.storm = 1;
  game.stormTarget = 1;
  game.stormLength = 99;
  step(300);
  ok('storm-drains-battery', game.battery < batStorm0);
  lines.push('storm battery ' + Math.round(batStorm0) + '->' + Math.round(game.battery));
  game.storm = 0;
  game.stormTarget = 0;

  // 5. Meteor impact directly above the rover must cost hull.
  const hullBefore = game.rover.hull;
  game.rover.meteors = [{ x: game.rover.x, y: game.rover.y - 120, vx: 0, vy: 400 }];
  step(30);
  ok('meteor-damages-hull', game.rover.hull < hullBefore);
  lines.push('meteor hull ' + Math.round(hullBefore) + '->' + Math.round(game.rover.hull));

  // 6. Sell at base: teleport home, press B, credits must rise.
  const creditsBefore = game.credits;
  sellAtBase();
  ok('sell-pays-credits', game.credits > creditsBefore);
  ok('sell-empties-cargo', game.cargo === 0);
  lines.push('sell credits ' + creditsBefore + '->' + game.credits
    + ' cargo=' + game.cargo);

  // 7. Win condition: sample every landmark via the same hold-F path.
  for (const m of game.sites.landmarks) {
    if (!m.sampled) sampleLandmark(m);
  }
  ok('win-after-8-samples', game.mode === 'won');
  lines.push('final mode=' + game.mode + ' sampled=' + game.sampled
    + '/8 credits=' + game.credits + ' hull=' + Math.round(game.rover.hull));

  const failed = lines.some((l) => l.startsWith('FAIL'));
  lines.unshift(failed ? 'SELFTEST FAIL' : 'SELFTEST PASS');
  return lines;
}
