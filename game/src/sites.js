// sites.js — landmark sites, mineral veins, solar beacons, scanning and
// sampling. The 8 landmarks are the survey manifest; finding them all wins.
'use strict';

import { RNG } from './random.js';
import { WORLD_WIDTH } from './terrain.js';

/** The 8 survey landmarks. x fractions spread the manifest across the map. */
export const LANDMARK_DEFS = [
  { id: 'monolith', name: 'Ancient Monolith', xFrac: 0.16,
    color: '#9fb4c8', value: 90,
    flavor: 'A black slab older than the dunes. Its face is warm to the touch.' },
  { id: 'crystal', name: 'Crystal Spire Field', xFrac: 0.28,
    color: '#7fe8d8', value: 70,
    flavor: 'Spires hum at 440 Hz. The crystals grow toward the twin moons.' },
  { id: 'frozen', name: 'Frozen Lake', xFrac: 0.38,
    color: '#a8d8ff', value: 60,
    flavor: 'Ice under dust. A drill sample fizzes — trapped gas, ancient air.' },
  { id: 'probe', name: 'Crashed Probe', xFrac: 0.48,
    color: '#e8c86a', value: 80,
    flavor: 'Survey probe K-77, lost 40 years ago. Its black box still blinks.' },
  { id: 'mesa', name: 'Obsidian Mesa', xFrac: 0.60,
    color: '#c86a9a', value: 75,
    flavor: 'Glass-smooth black rock. Something melted this mesa from above.' },
  { id: 'signal', name: 'Signal Spire', xFrac: 0.72,
    color: '#b8ff7f', value: 100,
    flavor: 'A spire broadcasting prime numbers on a loop. It knows we are here.' },
  { id: 'grove', name: 'Fungal Grove', xFrac: 0.84,
    color: '#ff9a6a', value: 65,
    flavor: 'Bioluminescent caps pulse in rhythm. The grove is listening.' },
  { id: 'lander', name: 'The Old Lander', xFrac: 0.95,
    color: '#d8d8d8', value: 110,
    flavor: 'The first landing craft, half-buried. A plaque reads: WE CAME IN PEACE.' },
];

/** Small collectible veins worth a few credits each. */
export const VEIN_NAMES = ['Ferrite Vein', 'Titanium Nodule', 'Helium Pocket', 'Quartz Seam'];

export class Sites {
  /**
   * @param {RNG} rng
   * @param {function(number): number} heightAt
   */
  constructor(rng, heightAt) {
    this.heightAt = heightAt;
    /** @type {Array<Object>} landmarks with runtime state */
    this.landmarks = LANDMARK_DEFS.map((d) => ({
      ...d,
      x: 420 + d.xFrac * (WORLD_WIDTH - 900),
      discovered: false,
      sampled: false,
      scanPulse: 0,
    }));
    /** @type {Array<Object>} mineral veins */
    this.veins = [];
    for (let i = 0; i < 18; i++) {
      const x = rng.range(600, WORLD_WIDTH - 200);
      this.veins.push({
        x,
        name: rng.pick(VEIN_NAMES),
        value: rng.int(8, 18),
        taken: false,
        hue: rng.pick([40, 200, 280]),
      });
    }
    /** Solar beacons recharge the battery when the rover parks nearby. */
    this.beacons = [1500, 3600, 5200].map((x) => ({ x, charge: 1 }));
    /** Landing base position (also the sell point). */
    this.baseX = 220;
  }

  /** Nearest undiscovered landmark within scanner range of x, or null. */
  nearestScannable(x, range) {
    let best = null;
    let bestD = Infinity;
    for (const lm of this.landmarks) {
      if (lm.discovered) continue;
      const d = Math.abs(lm.x - x);
      if (d < range && d < bestD) { best = lm; bestD = d; }
    }
    return best;
  }

  /** Nearest discovered-but-unsampled landmark within sample range. */
  nearestSampleable(x, range) {
    let best = null;
    let bestD = Infinity;
    for (const lm of this.landmarks) {
      if (!lm.discovered || lm.sampled) continue;
      const d = Math.abs(lm.x - x);
      if (d < range && d < bestD) { best = lm; bestD = d; }
    }
    for (const v of this.veins) {
      if (v.taken) continue;
      const d = Math.abs(v.x - x);
      if (d < range && d < bestD) { best = v; bestD = d; }
    }
    return best;
  }

  /** Count of landmarks discovered. */
  discoveredCount() {
    return this.landmarks.filter((l) => l.discovered).length;
  }

  /** Count of landmarks sampled. */
  sampledCount() {
    return this.landmarks.filter((l) => l.sampled).length;
  }

  // ---------------------------------------------------------------- rendering

  draw(ctx, camX, viewTop, time, scannerRange, roverX) {
    // Solar beacons.
    for (const b of this.beacons) {
      const bx = b.x - camX;
      const by = this.heightAt(b.x) - viewTop;
      ctx.save();
      ctx.translate(bx, by);
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -52);
      ctx.stroke();
      ctx.fillStyle = '#1a2a4a';
      ctx.fillRect(-16, -66, 32, 16);
      ctx.fillStyle = '#3a6ad8';
      ctx.fillRect(-13, -63, 26, 10);
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + b.x);
      ctx.fillStyle = `rgba(255, 215, 106, ${0.5 + pulse * 0.5})`;
      ctx.beginPath(); ctx.arc(0, -70, 4 + pulse * 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SOLAR', 0, -76);
      ctx.restore();
    }

    // Landing base.
    const bx = this.baseX - camX;
    const by = this.heightAt(this.baseX) - viewTop;
    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = '#3a4a5a';
    ctx.fillRect(-58, -46, 116, 46);
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(-58, -46, 116, 8);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BASE', 0, -54);
    ctx.fillStyle = '#7fe8d8';
    ctx.font = '11px monospace';
    ctx.fillText('SELL CARGO [B]', 0, -66);
    // dish
    ctx.strokeStyle = '#c8d4e0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, -46); ctx.lineTo(52, -72);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(56, -74, 10, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
    // blinking beacon light
    const bl = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255, 80, 80, ${0.4 + bl * 0.6})`;
    ctx.beginPath(); ctx.arc(-52, -52, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Mineral veins.
    for (const v of this.veins) {
      if (v.taken) continue;
      const vx = v.x - camX;
      if (vx < -40 || vx > 1320) continue;
      const vy = this.heightAt(v.x) - viewTop;
      ctx.save();
      ctx.translate(vx, vy);
      ctx.fillStyle = `hsl(${v.hue}, 85%, 60%)`;
      ctx.beginPath();
      ctx.moveTo(-7, 0); ctx.lineTo(-3, -12); ctx.lineTo(3, -9); ctx.lineTo(7, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(-1, -11, 2, 8);
      ctx.restore();
    }

    // Landmarks.
    for (const lm of this.landmarks) {
      const lx = lm.x - camX;
      if (lx < -120 || lx > 1400) continue;
      const ly = this.heightAt(lm.x) - viewTop;
      this._drawLandmark(ctx, lm, lx, ly, time, scannerRange, roverX);
    }
  }

  _drawLandmark(ctx, lm, lx, ly, time, scannerRange, roverX) {
    ctx.save();
    ctx.translate(lx, ly);
    // scan pulse ring while recently discovered
    if (lm.scanPulse > 0) {
      ctx.strokeStyle = `rgba(127, 232, 216, ${lm.scanPulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -30, (1 - lm.scanPulse) * 130 + 20, 0, Math.PI * 2);
      ctx.stroke();
    }
    switch (lm.id) {
      case 'monolith': {
        ctx.fillStyle = '#14181f';
        ctx.fillRect(-14, -92, 28, 92);
        ctx.fillStyle = '#2a3648';
        ctx.fillRect(-14, -92, 28, 8);
        ctx.fillStyle = '#7fe8d8';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('▮ ▮ ▮', 0, -50);
        break;
      }
      case 'crystal': {
        for (let i = 0; i < 5; i++) {
          const h = 34 + ((i * 29) % 40);
          ctx.fillStyle = `hsla(175, 90%, ${55 + i * 4}%, 0.95)`;
          ctx.beginPath();
          ctx.moveTo(-22 + i * 11, 0);
          ctx.lineTo(-17 + i * 11, -h);
          ctx.lineTo(-12 + i * 11, 0);
          ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'frozen': {
        ctx.fillStyle = '#a8d8ff';
        ctx.beginPath();
        ctx.ellipse(0, -4, 62, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(-12, -8, 30, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'probe': {
        ctx.rotate(-0.5);
        ctx.fillStyle = '#c8a03a';
        ctx.fillRect(-26, -16, 52, 16);
        ctx.fillStyle = '#e8c86a';
        ctx.fillRect(-26, -16, 52, 5);
        ctx.fillStyle = '#ff5040';
        const bl = 0.5 + 0.5 * Math.sin(time * 4);
        ctx.globalAlpha = 0.4 + bl * 0.6;
        ctx.beginPath(); ctx.arc(24, -8, 4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
      case 'mesa': {
        ctx.fillStyle = '#1a1218';
        ctx.beginPath();
        ctx.moveTo(-40, 0); ctx.lineTo(-30, -64); ctx.lineTo(30, -64); ctx.lineTo(40, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(200,106,154,0.5)';
        ctx.fillRect(-30, -64, 60, 6);
        break;
      }
      case 'signal': {
        ctx.strokeStyle = '#b8ff7f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(0, -96);
        ctx.stroke();
        ctx.fillStyle = '#b8ff7f';
        ctx.beginPath(); ctx.arc(0, -100, 7, 0, Math.PI * 2); ctx.fill();
        const p = 0.5 + 0.5 * Math.sin(time * 2.2);
        ctx.strokeStyle = `rgba(184, 255, 127, ${0.25 + p * 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, -100, 16 + p * 14, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -100, 30 + p * 18, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'grove': {
        for (let i = 0; i < 6; i++) {
          const gx = -30 + i * 12;
          const gh = 14 + ((i * 17) % 16);
          const glow = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.3);
          ctx.fillStyle = `rgba(255, 154, 106, ${0.55 + glow * 0.4})`;
          ctx.beginPath();
          ctx.ellipse(gx, -gh, 7, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#8a4a33';
          ctx.fillRect(gx - 1.5, -gh, 3, gh);
        }
        break;
      }
      case 'lander': {
        ctx.fillStyle = '#8a8f96';
        ctx.beginPath();
        ctx.moveTo(-34, 0); ctx.lineTo(-22, -52); ctx.lineTo(22, -52); ctx.lineTo(34, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d8d8d8';
        ctx.fillRect(-22, -52, 44, 8);
        ctx.strokeStyle = '#5a5f66';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-34, 0); ctx.lineTo(-48, -6);
        ctx.moveTo(34, 0); ctx.lineTo(48, -6);
        ctx.stroke();
        break;
      }
      default: break;
    }
    ctx.restore();

    // Label + status marker.
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px monospace';
    if (lm.discovered) {
      ctx.fillStyle = lm.sampled ? '#8aff9a' : '#ffd76a';
      ctx.fillText((lm.sampled ? '✓ ' : '◆ ') + lm.name.toUpperCase(), lx, ly - 108);
      if (!lm.sampled) {
        ctx.fillStyle = '#7fe8d8';
        ctx.font = '11px monospace';
        ctx.fillText('[F] SAMPLE  ·  ' + lm.value + ' CR', lx, ly - 92);
      }
    } else if (Math.abs(roverX - lm.x) < scannerRange) {
      ctx.fillStyle = '#7fe8d8';
      ctx.fillText('? UNKNOWN SIGNAL — [E] SCAN', lx, ly - 108);
    }
    ctx.restore();
  }
}
