// rover.js — the six-wheeled survey rover: driving physics, suspension,
// sampling arm, dust particles, meteors, and rover rendering.
'use strict';

export const ROVER = {
  width: 64,
  height: 26,
  wheelR: 9,
};

/**
 * Rover state + physics. The rover follows the terrain when grounded and
 * goes ballistic over crests at speed; the arm reaches toward the mouse.
 */
export class Rover {
  /**
   * @param {function(number): number} heightAt
   * @param {function(number): number} angleAt
   */
  constructor(heightAt, angleAt) {
    this.heightAt = heightAt;
    this.angleAt = angleAt;
    this.reset(220);
    this.wheelSpin = 0;
    /** dust particles emitted while driving: {x, y, vx, vy, life} */
    this.dust = [];
    /** meteors currently falling: {x, y, vx, vy} */
    this.meteors = [];
    this.meteorTimer = 6;
    /** sampling arm angle (radians, world space) */
    this.armAngle = -0.6;
    this.armExtend = 0;
    this.sampling = 0; // 0..1 progress of current sample
  }

  reset(x) {
    this.x = x;
    this.y = this.heightAt(x);
    this.vx = 0;
    this.vy = 0;
    this.angle = this.angleAt(x);
    this.grounded = true;
    this.hull = 100;
    this.flip = 1; // facing: 1 right, -1 left
    this.wheelSpin = 0;
    this.dust = [];
    this.meteors = [];
    this.meteorTimer = 6;
    this.sampling = 0;
  }

  /**
   * Step physics by dt seconds.
   * @param {number} dt
   * @param {number} drive -1..1 throttle input
   * @param {number} grip 0..1 wheel upgrade multiplier
   * @param {number} storm 0..1 storm intensity
   * @param {number} time current game time (for meteor spawn timing)
   * @param {function(string): void} onEvent callback for 'meteor-hit' etc.
   */
  update(dt, drive, grip, storm, time, onEvent) {
    const ACCEL = 340 * grip;
    const MAXV = 235 * (0.85 + grip * 0.3);
    const GRAV = 520;

    if (this.grounded) {
      const slope = Math.tan(this.angle);
      // gravity pulls the rover down slopes
      this.vx += -slope * 60 * dt;
      this.vx += drive * ACCEL * dt;
      // rolling drag + brake when reversing input
      this.vx -= this.vx * 0.55 * dt;
      if (drive !== 0 && Math.sign(drive) !== Math.sign(this.vx) && Math.abs(this.vx) > 20) {
        this.vx -= Math.sign(this.vx) * 260 * dt; // brake
      }
      this.vx = Math.max(-MAXV, Math.min(MAXV, this.vx));
      this.x += this.vx * dt;
      const gy = this.heightAt(this.x);
      const newAngle = this.angleAt(this.x);
      // launch off a crest when moving fast over a sharp drop
      const drop = gy - this.y;
      if (drop > 26 && Math.abs(this.vx) > 150) {
        this.grounded = false;
        this.vy = -40;
      } else {
        this.y = gy;
        this.angle += (newAngle - this.angle) * Math.min(1, dt * 10);
      }
    } else {
      this.vy += GRAV * dt;
      this.vx += drive * ACCEL * 0.35 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const gy = this.heightAt(this.x);
      if (this.y >= gy) {
        this.y = gy;
        const impact = this.vy;
        this.vy = 0;
        this.grounded = true;
        this.angle = this.angleAt(this.x);
        if (impact > 420) {
          this.hull -= Math.min(22, (impact - 420) * 0.06);
          if (onEvent) onEvent('hard-landing');
        }
      }
    }

    // World bounds.
    if (this.x < 60) { this.x = 60; this.vx = Math.max(0, this.vx); }
    if (this.x > 6340) { this.x = 6340; this.vx = Math.min(0, this.vx); }
    if (drive !== 0) this.flip = drive > 0 ? 1 : -1;

    this.wheelSpin += (this.vx / ROVER.wheelR) * dt;

    // Dust kicked up by the wheels.
    if (this.grounded && Math.abs(this.vx) > 40 && Math.random() < 0.5) {
      this.dust.push({
        x: this.x - this.flip * 26,
        y: this.y - 4,
        vx: -this.flip * (20 + Math.random() * 30),
        vy: -(10 + Math.random() * 26),
        life: 0.7,
      });
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy -= 12 * dt;
      d.life -= dt;
      if (d.life <= 0) this.dust.splice(i, 1);
    }
    if (this.dust.length > 90) this.dust.splice(0, this.dust.length - 90);

    // Meteor shower during storms.
    this.meteorTimer -= dt;
    if (storm > 0.3 && this.meteorTimer <= 0) {
      this.meteorTimer = 1.6 + Math.random() * 2.2;
      this.meteors.push({
        x: this.x + (Math.random() - 0.5) * 700,
        y: -30,
        vx: (Math.random() - 0.5) * 60,
        vy: 380 + Math.random() * 160,
      });
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const gy = this.heightAt(m.x);
      if (m.y >= gy) {
        const dist = Math.abs(m.x - this.x);
        if (dist < 70) {
          this.hull -= 12;
          if (onEvent) onEvent('meteor-hit');
        } else if (dist < 220) {
          if (onEvent) onEvent('meteor-near');
        }
        this.meteors.splice(i, 1);
      }
    }
  }

  /** Aim the sampling arm at a screen-space point (mouse). */
  aimAt(mouseWorldX, mouseWorldY) {
    const dx = mouseWorldX - this.x;
    const dy = mouseWorldY - (this.y - 18);
    const target = Math.atan2(dy, dx);
    let diff = target - this.armAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.armAngle += diff * 0.25;
    this.armExtend += ((dx * dx + dy * dy < 220 * 220 ? 1 : 0.4) - this.armExtend) * 0.2;
  }

  // ---------------------------------------------------------------- rendering

  draw(ctx, camX, viewTop, time) {
    const sx = this.x - camX;
    const sy = this.y - viewTop;

    // Dust particles.
    ctx.save();
    for (const d of this.dust) {
      ctx.globalAlpha = Math.max(0, d.life * 0.45);
      ctx.fillStyle = '#d8a070';
      ctx.beginPath();
      ctx.arc(d.x - camX, d.y - viewTop, 3 + (0.7 - d.life) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Meteors (screen space streaks).
    ctx.save();
    ctx.strokeStyle = '#ffb060';
    ctx.lineWidth = 3;
    for (const m of this.meteors) {
      ctx.beginPath();
      ctx.moveTo(m.x - camX, m.y - viewTop);
      ctx.lineTo(m.x - camX - m.vx * 0.09, m.y - viewTop - m.vy * 0.09);
      ctx.stroke();
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath();
      ctx.arc(m.x - camX, m.y - viewTop, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Rover body.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.angle);
    ctx.scale(this.flip, 1);

    // Chassis.
    const bodyG = ctx.createLinearGradient(0, -26, 0, 0);
    bodyG.addColorStop(0, '#e8e4d8');
    bodyG.addColorStop(0.55, '#c8c4b8');
    bodyG.addColorStop(1, '#8a8578');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-32, -6);
    ctx.lineTo(-28, -22);
    ctx.lineTo(18, -24);
    ctx.lineTo(30, -12);
    ctx.lineTo(30, -6);
    ctx.closePath();
    ctx.fill();
    // orange stripe
    ctx.fillStyle = '#e86a2a';
    ctx.fillRect(-28, -14, 56, 4);
    // cab window
    ctx.fillStyle = '#1a2a4a';
    ctx.beginPath();
    ctx.moveTo(8, -22);
    ctx.lineTo(20, -22);
    ctx.lineTo(26, -12);
    ctx.lineTo(8, -12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(127,232,216,0.7)';
    ctx.fillRect(11, -20, 10, 7);
    // mast + camera head
    ctx.strokeStyle = '#5a5f66';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(-14, -38);
    ctx.stroke();
    ctx.fillStyle = '#2a2f36';
    ctx.fillRect(-19, -42, 10, 6);
    ctx.fillStyle = '#ff5040';
    const blink = 0.5 + 0.5 * Math.sin(time * 3.2);
    ctx.globalAlpha = 0.4 + blink * 0.6;
    ctx.beginPath(); ctx.arc(-14, -44, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // dish
    ctx.strokeStyle = '#c8d4e0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(26, -30, 7, Math.PI * 1.1, Math.PI * 2.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(26, -24); ctx.lineTo(26, -16);
    ctx.stroke();

    // Sampling arm (aimed).
    ctx.save();
    ctx.translate(6, -16);
    ctx.rotate(this.armAngle - this.angle * 0); // armAngle is world-space; body rotated by angle
    ctx.rotate(-this.angle);
    const armLen = 26 * this.armExtend + 8;
    ctx.strokeStyle = '#8a8578';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(this.armAngle) * armLen, Math.sin(this.armAngle) * armLen);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(Math.cos(this.armAngle) * armLen, Math.sin(this.armAngle) * armLen, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Wheels with suspension struts (6 wheels).
    const wheelXs = [-26, -13, 0, 13, 26];
    // (5 visible + 1 far-side hint = six-wheeled look)
    for (const wx of wheelXs) {
      const wy = -ROVER.wheelR + 2 + Math.sin(time * 8 + wx) * 0.4;
      ctx.strokeStyle = '#5a5f66';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx, -8);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(this.wheelSpin);
      ctx.fillStyle = '#1e2126';
      ctx.beginPath();
      ctx.arc(0, 0, ROVER.wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a8f96';
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(s * 2.09) * ROVER.wheelR, Math.sin(s * 2.09) * ROVER.wheelR);
        ctx.stroke();
      }
      ctx.fillStyle = '#c8c4b8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // sixth wheel hint (far side, darker, offset)
    ctx.save();
    ctx.translate(-6, -ROVER.wheelR + 4);
    ctx.fillStyle = 'rgba(20,22,26,0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, ROVER.wheelR - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Sampling progress ring above the rover.
    if (this.sampling > 0) {
      ctx.save();
      ctx.translate(sx, sy - 58);
      ctx.strokeStyle = 'rgba(127,232,216,0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#7fe8d8';
      ctx.beginPath();
      ctx.arc(0, 0, 14, -Math.PI / 2, -Math.PI / 2 + this.sampling * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7fe8d8';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SAMPLING', 0, -22);
      ctx.restore();
    }
  }
}
