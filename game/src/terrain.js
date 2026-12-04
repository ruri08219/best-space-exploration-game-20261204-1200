// terrain.js — procedural alien surface: heightfield, craters, mesas,
// crystal fields, solar beacons, and all terrain rendering.
'use strict';

import { RNG } from './random.js';

export const WORLD_WIDTH = 6400;   // px of drivable surface
export const GROUND_Y = 470;       // baseline ground height in world coords

/**
 * Terrain owns the heightfield and every static surface feature.
 * Height is a sum of smooth noise octaves plus hand-placed craters and a
 * mesa plateau, all derived from the seed so the world is reproducible.
 */
export class Terrain {
  /**
   * @param {RNG} rng
   */
  constructor(rng) {
    this.rng = rng;
    this.noise = rng.makeNoise(4, 0.0011);
    this.noise2 = rng.makeNoise(3, 0.0042);
    /** craters: {x, r, depth} — carved into the heightfield */
    this.craters = [];
    /** mesas: {x, w, h} — flat-topped plateaus */
    this.mesas = [];
    /** crystal clusters: {x, y, n, hue} drawn on the surface */
    this.crystals = [];
    /** decorative rocks */
    this.rocks = [];
    /** distant background ridge silhouettes (parallax) */
    this.ridges = [];
    this._generate();
  }

  _generate() {
    const r = this.rng;
    // Craters: wide bowls scattered away from the landing base (x < 500).
    for (let i = 0; i < 9; i++) {
      const x = r.range(700, WORLD_WIDTH - 300);
      this.craters.push({ x, r: r.range(90, 210), depth: r.range(28, 62) });
    }
    // Mesas: flat-topped rock plateaus.
    for (let i = 0; i < 5; i++) {
      const x = r.range(900, WORLD_WIDTH - 500);
      this.mesas.push({ x, w: r.range(180, 320), h: r.range(55, 120) });
    }
    // Crystal fields cluster near craters and mesas.
    for (let i = 0; i < 26; i++) {
      const cx = r.range(500, WORLD_WIDTH - 200);
      this.crystals.push({
        x: cx,
        n: r.int(3, 7),
        hue: r.pick([175, 190, 285, 310]),
        scale: r.range(0.7, 1.5),
      });
    }
    for (let i = 0; i < 90; i++) {
      this.rocks.push({ x: r.range(0, WORLD_WIDTH), s: r.range(3, 12) });
    }
    for (let i = 0; i < 3; i++) {
      this.ridges.push({ offset: r.range(0, 900), amp: r.range(40, 90), hue: 258 + i * 8 });
    }
  }

  /** Raw smooth height before craters/mesas, in world px. */
  _baseHeight(x) {
    return GROUND_Y
      + this.noise(x) * 95
      + this.noise2(x) * 26;
  }

  /** Final ground height at world x. */
  heightAt(x) {
    let y = this._baseHeight(x);
    for (const c of this.craters) {
      const d = Math.abs(x - c.x);
      if (d < c.r) {
        const t = d / c.r;
        y += c.depth * (Math.cos(t * Math.PI) * 0.5 + 0.5);
      }
    }
    for (const m of this.mesas) {
      const d = Math.abs(x - m.x);
      if (d < m.w / 2) {
        const edge = Math.min(1, (m.w / 2 - d) / 26);
        const t = edge * edge * (3 - 2 * edge); // smoothstep
        y -= m.h * t;
      }
    }
    return y;
  }

  /** Slope (dy/dx) at x, for aligning the rover. */
  slopeAt(x) {
    return (this.heightAt(x + 6) - this.heightAt(x - 6)) / 12;
  }

  /** Surface normal angle at x. */
  angleAt(x) {
    return Math.atan(this.slopeAt(x));
  }

  // ---------------------------------------------------------------- rendering

  /** Draw the sky: gradient, stars, ringed planet, twin moons. */
  drawSky(ctx, camX, W, H, time, storm) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (storm > 0.4) {
      g.addColorStop(0, '#3a2b33');
      g.addColorStop(0.55, '#6b4a3a');
      g.addColorStop(1, '#2a1a20');
    } else {
      g.addColorStop(0, '#0b0620');
      g.addColorStop(0.45, '#2a1145');
      g.addColorStop(0.75, '#7a2d4d');
      g.addColorStop(1, '#c65a3c');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Stars (fixed positions, twinkle by time).
    ctx.save();
    for (let i = 0; i < 110; i++) {
      const sx = (i * 137.5) % W;
      const sy = (i * 71.3) % 300;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i));
      ctx.globalAlpha = tw * (storm > 0.4 ? 0.25 : 0.9);
      ctx.fillStyle = i % 7 === 0 ? '#ffd9a0' : '#ffffff';
      ctx.fillRect(sx, sy, i % 11 === 0 ? 2.5 : 1.5, i % 11 === 0 ? 2.5 : 1.5);
    }
    ctx.restore();

    // Ringed planet, big in the sky (parallax 0.15).
    const px = W * 0.72 - camX * 0.05;
    const py = 118;
    ctx.save();
    ctx.globalAlpha = storm > 0.4 ? 0.45 : 0.95;
    // rings (behind planet)
    ctx.strokeStyle = '#d9b48a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(px, py, 118, 26, -0.32, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f0d0a0';
    ctx.beginPath();
    ctx.ellipse(px, py, 138, 32, -0.32, Math.PI, Math.PI * 2);
    ctx.stroke();
    // planet disc
    const pg = ctx.createLinearGradient(px - 60, py - 60, px + 60, py + 60);
    pg.addColorStop(0, '#e8b06a');
    pg.addColorStop(0.5, '#b45a3c');
    pg.addColorStop(1, '#6e2f4a');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, 62, 0, Math.PI * 2);
    ctx.fill();
    // bands
    ctx.fillStyle = 'rgba(255,220,170,0.35)';
    ctx.beginPath(); ctx.ellipse(px, py - 18, 58, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(90,30,60,0.4)';
    ctx.beginPath(); ctx.ellipse(px, py + 22, 56, 10, 0, 0, Math.PI * 2); ctx.fill();
    // rings (front)
    ctx.strokeStyle = '#e8c89a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(px, py, 118, 26, -0.32, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // Twin moons.
    this._moon(ctx, W * 0.18 - camX * 0.03, 84, 20, '#e8e4d8', storm);
    this._moon(ctx, W * 0.30 - camX * 0.03, 56, 11, '#c9b8e8', storm);
  }

  _moon(ctx, x, y, r, color, storm) {
    ctx.save();
    ctx.globalAlpha = storm > 0.4 ? 0.5 : 0.9;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,110,140,0.5)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.28, 0, Math.PI * 2);
    ctx.arc(x + r * 0.35, y + r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Distant ridges, parallax layers. */
  drawRidges(ctx, camX, W, H) {
    this.ridges.forEach((ridge, li) => {
      const par = 0.25 + li * 0.15;
      ctx.fillStyle = `hsl(${ridge.hue}, 38%, ${16 + li * 5}%)`;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let sx = 0; sx <= W; sx += 16) {
        const wx = sx + camX * par + ridge.offset;
        const y = H * 0.62 - Math.abs(Math.sin(wx * 0.004 + li)) * ridge.amp
          - Math.sin(wx * 0.0013 + li * 2) * 30;
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    });
  }

  /** The ground itself: layered fill, crater shading, crystals, rocks. */
  drawGround(ctx, camX, W, H, viewTop) {
    const x0 = Math.max(0, camX - 40);
    const x1 = Math.min(WORLD_WIDTH, camX + W + 40);
    // Main body.
    ctx.beginPath();
    ctx.moveTo(x0 - camX, H + 200);
    for (let wx = x0; wx <= x1; wx += 8) {
      ctx.lineTo(wx - camX, this.heightAt(wx) - viewTop);
    }
    ctx.lineTo(x1 - camX, H + 200);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 300, 0, H);
    g.addColorStop(0, '#8a4a33');
    g.addColorStop(0.35, '#6b3527');
    g.addColorStop(1, '#33161d');
    ctx.fillStyle = g;
    ctx.fill();

    // Top crust highlight + darker sub-layer line.
    ctx.beginPath();
    for (let wx = x0; wx <= x1; wx += 8) {
      const y = this.heightAt(wx) - viewTop;
      if (wx === x0) ctx.moveTo(wx - camX, y);
      else ctx.lineTo(wx - camX, y);
    }
    ctx.strokeStyle = '#c98a5a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    for (let wx = x0; wx <= x1; wx += 8) {
      const y = this.heightAt(wx) + 14 - viewTop;
      if (wx === x0) ctx.moveTo(wx - camX, y);
      else ctx.lineTo(wx - camX, y);
    }
    ctx.strokeStyle = 'rgba(40,16,20,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Crystals (drawn on the surface, glowing).
    for (const c of this.crystals) {
      if (c.x < x0 - 60 || c.x > x1 + 60) continue;
      const cy = this.heightAt(c.x) - viewTop;
      const sx = c.x - camX;
      for (let i = 0; i < c.n; i++) {
        const off = (i - c.n / 2) * 9;
        const h = (14 + ((i * 37) % 22)) * c.scale;
        const lean = ((i * 53) % 20 - 10) * 0.02;
        ctx.save();
        ctx.translate(sx + off, cy);
        ctx.rotate(lean);
        const cg = ctx.createLinearGradient(0, 0, 0, -h);
        cg.addColorStop(0, `hsla(${c.hue}, 90%, 65%, 0.95)`);
        cg.addColorStop(1, `hsla(${c.hue}, 95%, 85%, 0.95)`);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(-4.5, 0);
        ctx.lineTo(0, -h);
        ctx.lineTo(4.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = `hsla(${c.hue}, 95%, 80%, 0.18)`;
      ctx.beginPath();
      ctx.ellipse(sx, cy - 4, 34 * c.scale, 12 * c.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rocks.
    ctx.fillStyle = '#5a2c22';
    for (const rk of this.rocks) {
      if (rk.x < x0 || rk.x > x1) continue;
      const ry = this.heightAt(rk.x) - viewTop;
      ctx.beginPath();
      ctx.ellipse(rk.x - camX, ry - rk.s * 0.4, rk.s, rk.s * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Dust motes drifting in the air (ambient life). */
  drawDust(ctx, camX, W, H, time, storm) {
    const n = storm > 0.3 ? 90 : 26;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const px = ((i * 173.7 + time * (18 + i % 5 * 9)) % (W + 40)) - 20;
      const py = (i * 97.3) % (H * 0.7) + 40;
      ctx.globalAlpha = storm > 0.3 ? 0.35 : 0.16;
      ctx.fillStyle = storm > 0.3 ? '#d8a070' : '#e8c9a0';
      const s = 1 + (i % 3);
      ctx.fillRect(px, py, s, s);
    }
    ctx.restore();
  }
}
