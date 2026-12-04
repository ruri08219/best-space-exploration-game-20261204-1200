// hud.js — HUD, discovery log, objective tracker, title / pause /
// game-over / victory screens, and the upgrade shop. All canvas-drawn.
'use strict';

export const LOG_MAX = 6;

export class HUD {
  constructor() {
    /** @type {Array<{text: string, tone: string}>} */
    this.log = [];
    this.toast = '';      // big center message
    this.toastT = 0;      // seconds remaining
    this.shopOpen = false;
  }

  addLog(text, tone) {
    this.log.unshift({ text, tone: tone || 'info' });
    if (this.log.length > LOG_MAX) this.log.pop();
  }

  showToast(text, seconds) {
    this.toast = text;
    this.toastT = seconds || 2.5;
  }

  update(dt) {
    if (this.toastT > 0) this.toastT -= dt;
  }

  // ------------------------------------------------------------- top bar

  drawTopBar(ctx, W, state) {
    ctx.save();
    // backdrop
    ctx.fillStyle = 'rgba(8, 6, 20, 0.72)';
    ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = '#7fe8d8';
    ctx.fillRect(0, 46, W, 2);

    ctx.textBaseline = 'middle';
    // Credits
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 19px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('◈ ' + state.credits.toLocaleString('en-US') + ' CR', 14, 24);
    // Battery gauge
    const bx = 190;
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('BATTERY', bx, 15);
    ctx.fillStyle = '#222233';
    ctx.fillRect(bx, 24, 150, 12);
    const bFrac = Math.max(0, state.battery / state.batteryMax);
    ctx.fillStyle = bFrac > 0.5 ? '#7fe8d8' : bFrac > 0.22 ? '#ffd76a' : '#ff5040';
    ctx.fillRect(bx, 24, 150 * bFrac, 12);
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, 24, 150, 12);
    ctx.fillStyle = '#0b0620';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(state.battery) + '%', bx + 75, 30);
    ctx.textAlign = 'left';
    // Hull
    const hx = 360;
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('HULL', hx, 15);
    ctx.fillStyle = '#222233';
    ctx.fillRect(hx, 24, 110, 12);
    ctx.fillStyle = state.hull > 50 ? '#8aff9a' : state.hull > 25 ? '#ffd76a' : '#ff5040';
    ctx.fillRect(hx, 24, 110 * Math.max(0, state.hull / 100), 12);
    ctx.strokeStyle = '#e8e4d8';
    ctx.strokeRect(hx, 24, 110, 12);
    // Cargo
    const cx = 500;
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('CARGO', cx, 15);
    ctx.fillStyle = '#ff9a6a';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(state.cargo + ' / ' + state.cargoMax + '  (' + state.cargoValue + ' CR)', cx, 31);
    // Objective
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7fe8d8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('SURVEY ' + state.found + ' / 8 LANDMARKS', W - 14, 17);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '12px monospace';
    ctx.fillText(state.objective, W - 14, 35);
    ctx.restore();
  }

  // ------------------------------------------------------------- log panel

  drawLog(ctx, W, H) {
    const pw = 330;
    const px = W - pw - 12;
    const py = 58;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 20, 0.66)';
    ctx.fillRect(px, py, pw, 22 + this.log.length * 20 + 8);
    ctx.fillStyle = '#7fe8d8';
    ctx.fillRect(px, py, pw, 22);
    ctx.fillStyle = '#0b0620';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('▤ DISCOVERY LOG', px + 8, py + 11);
    ctx.textBaseline = 'alphabetic';
    this.log.forEach((entry, i) => {
      const y = py + 22 + 16 + i * 20;
      ctx.fillStyle = entry.tone === 'good' ? '#8aff9a'
        : entry.tone === 'bad' ? '#ff8a7a'
        : entry.tone === 'warn' ? '#ffd76a' : '#e8e4d8';
      ctx.font = '12px monospace';
      // Truncate so long flavor lines never squash inside the panel.
      const text = entry.text.length > 42
        ? entry.text.slice(0, 41) + '…'
        : entry.text;
      ctx.fillText('› ' + text, px + 8, y);
    });
    ctx.restore();
  }

  // ------------------------------------------------------------- bottom hints

  drawHints(ctx, W, H, state) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 20, 0.6)';
    ctx.fillRect(0, H - 30, W, 30);
    ctx.fillStyle = '#c8c4b8';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Short base hint when a storm/beacon prefix is also shown, so the
    // whole line always fits the 1280px width.
    const alert = state.storm > 0.3 || state.nearBeacon;
    let hint = alert
      ? 'A/D drive · E scan · F sample · B sell · U upgrades · P pause · M mute'
      : 'A/D or ←/→ drive   ·   E scan   ·   F sample   ·   B sell at base   ·   U upgrades   ·   P pause   ·   M mute';
    if (state.nearBeacon) hint = '⚡ SOLAR BEACON — battery recharging…   ·   ' + hint;
    if (state.storm > 0.3) hint = '☄ DUST STORM — seek shelter, shield up!   ·   ' + hint;
    ctx.fillText(hint, W / 2, H - 15);
    ctx.restore();
  }

  // ------------------------------------------------------------- minimap strip

  drawProgress(ctx, W, H, roverX, landmarks, beacons, baseX, scannerRange) {
    const mw = 420;
    const mx = (W - mw) / 2;
    const my = H - 52;
    const toX = (wx) => mx + (wx / 6400) * mw;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 20, 0.66)';
    ctx.fillRect(mx - 8, my - 8, mw + 16, 20);
    // track
    ctx.fillStyle = '#4a3040';
    ctx.fillRect(mx, my, mw, 4);
    // beacons
    ctx.fillStyle = '#ffd76a';
    for (const b of beacons) ctx.fillRect(toX(b.x) - 1, my - 2, 3, 8);
    // base
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(toX(baseX) - 2, my - 3, 5, 10);
    // landmarks
    for (const lm of landmarks) {
      ctx.fillStyle = lm.sampled ? '#8aff9a' : lm.discovered ? '#ffd76a' : '#7f8fa8';
      ctx.beginPath();
      ctx.arc(toX(lm.x), my + 2, lm.discovered ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // scanner range
    ctx.strokeStyle = 'rgba(127,232,216,0.5)';
    ctx.beginPath();
    ctx.arc(toX(roverX), my + 2, (scannerRange / 6400) * mw, 0, Math.PI * 2);
    ctx.stroke();
    // rover
    ctx.fillStyle = '#ff5040';
    ctx.beginPath();
    ctx.moveTo(toX(roverX), my - 7);
    ctx.lineTo(toX(roverX) - 5, my + 6);
    ctx.lineTo(toX(roverX) + 5, my + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------- toast

  drawToast(ctx, W, H) {
    if (this.toastT <= 0 || !this.toast) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.toastT);
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,6,20,0.7)';
    const tw = ctx.measureText(this.toast).width + 36;
    ctx.fillRect((W - tw) / 2, 78, tw, 44);
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(this.toast, W / 2, 107);
    ctx.restore();
  }

  // ------------------------------------------------------------- storm vignette

  drawStorm(ctx, W, H, storm) {
    if (storm <= 0.02) return;
    ctx.save();
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(180,110,60,0)');
    g.addColorStop(1, `rgba(160,90,50,${storm * 0.55})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(200,130,70,${storm * 0.16})`;
    ctx.fillRect(0, 0, W, H);
    // warning banner
    ctx.fillStyle = `rgba(255,80,64,${0.5 + 0.3 * Math.sin(Date.now() / 180)})`;
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ DUST STORM — BATTERY DRAINING · METEORS INBOUND ⚠', W / 2, 66);
    ctx.restore();
  }

  // ------------------------------------------------------------- shop overlay

  drawShop(ctx, W, H, state, upgrades) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,3,12,0.82)';
    ctx.fillRect(0, 0, W, H);
    const bw = 520;
    const bx = (W - bw) / 2;
    const by = 120;
    ctx.fillStyle = '#141024';
    ctx.fillRect(bx, by, bw, 380);
    ctx.strokeStyle = '#7fe8d8';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, 380);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ROVER UPGRADES — BASE WORKSHOP', W / 2, by + 38);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '14px monospace';
    ctx.fillText('Credits: ' + state.credits + ' CR   (press 1-4 to buy, U / Esc to close)', W / 2, by + 62);
    const rows = [
      ['1', 'BIG BATTERY', 'Max battery +40%', upgrades.battery, 60],
      ['2', 'GRIP WHEELS', 'Faster, better hill grip', upgrades.wheels, 50],
      ['3', 'LONG-RANGE SCANNER', 'Scan range +60%', upgrades.scanner, 70],
      ['4', 'STORM SHIELD', 'Storm drain & meteor damage halved', upgrades.shield, 80],
    ];
    rows.forEach((r, i) => {
      const y = by + 96 + i * 62;
      const owned = r[3] > 0;
      ctx.fillStyle = owned ? 'rgba(127,232,216,0.14)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(bx + 20, y, bw - 40, 50);
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('[' + r[0] + '] ' + r[1] + (owned ? '  ✓ OWNED' : ''), bx + 32, y + 20);
      ctx.fillStyle = '#c8c4b8';
      ctx.font = '13px monospace';
      ctx.fillText(r[2], bx + 32, y + 40);
      ctx.fillStyle = owned ? '#8aff9a' : '#ffd76a';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(owned ? '—' : r[4] + ' CR', bx + bw - 32, y + 30);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a8578';
    ctx.font = '12px monospace';
    ctx.fillText('Upgrades are bought at the landing base only.', W / 2, by + 352);
    ctx.restore();
  }

  // ------------------------------------------------------------- full screens

  drawTitle(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,3,12,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 64px monospace';
    ctx.fillText('DUSTFALL', W / 2, 190);
    ctx.fillStyle = '#7fe8d8';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('ROVER OF KEPLER-442b', W / 2, 232);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '15px monospace';
    ctx.fillText('Drive the survey rover across an alien desert. Scan the unknown,', W / 2, 292);
    ctx.fillText('sample what you find, sell it at base — and finish the survey', W / 2, 314);
    ctx.fillText('of all 8 landmarks before your battery or hull gives out.', W / 2, 336);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('▶  PRESS ENTER OR CLICK TO START  ◀', W / 2, 400);
    ctx.fillStyle = '#c8c4b8';
    ctx.font = '13px monospace';
    ctx.fillText('A/D or ←/→ drive · mouse aims the sampling arm · E scan · F sample', W / 2, 446);
    ctx.fillText('B sell cargo at base · U upgrades at base · P pause · M mute', W / 2, 468);
    ctx.fillStyle = '#8a8578';
    ctx.font = '12px monospace';
    ctx.fillText('A free exploration game — no account, no downloads, just dust.', W / 2, 640);
    ctx.restore();
  }

  drawPause(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,3,12,0.7)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 40px monospace';
    ctx.fillText('PAUSED', W / 2, H / 2 - 10);
    ctx.font = '16px monospace';
    ctx.fillText('Press P or click to resume', W / 2, H / 2 + 30);
    ctx.restore();
  }

  drawEnd(ctx, W, H, won, state) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,3,12,0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#8aff9a' : '#ff8a7a';
    ctx.font = 'bold 52px monospace';
    ctx.fillText(won ? 'SURVEY COMPLETE!' : 'ROVER LOST', W / 2, 210);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '17px monospace';
    if (won) {
      ctx.fillText('All 8 landmarks surveyed. Kepler-442b is mapped —', W / 2, 262);
      ctx.fillText('the first human outpost can land now. Well driven, surveyor.', W / 2, 288);
    } else {
      ctx.fillText(state.hull <= 0
        ? 'Hull integrity reached zero out on the dust.'
        : 'Battery died far from base. The rover sleeps under twin moons.', W / 2, 262);
      ctx.fillText('The survey data was beamed home anyway. Try again, surveyor.', W / 2, 288);
    }
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('LANDMARKS ' + state.found + '/8   ·   SAMPLES SOLD ' + state.soldCount +
      '   ·   CREDITS ' + state.credits, W / 2, 350);
    ctx.fillStyle = '#c8c4b8';
    ctx.font = '15px monospace';
    ctx.fillText('Press R to drive again', W / 2, 410);
    ctx.restore();
  }
}
