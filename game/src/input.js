// input.js — keyboard + mouse state, edge-triggered "just pressed" keys.
// The game polls this every frame; shots and selftest drive it directly.
'use strict';

export class Input {
  constructor() {
    /** @type {Set<string>} currently held key codes */
    this.keys = new Set();
    /** @type {Set<string>} keys pressed since last frame (consumed by poll) */
    this.pressed = new Set();
    /** mouse position in canvas CSS pixels */
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mouseClicked = false;
    this.anyKey = false;
    this._onKeyDown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.anyKey = true;
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => { this.keys.clear(); this.mouseDown = false; };
  }

  attach(canvas) {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      this.mouseClicked = true;
      this.anyKey = true;
    });
    window.addEventListener('mouseup', () => { this.mouseDown = false; });
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }

  /** True while the key is held. */
  held(code) {
    return this.keys.has(code);
  }

  /** True only on the frame the key went down. */
  justPressed(code) {
    return this.pressed.has(code);
  }

  /** Left/right drive intent: -1, 0 or +1. */
  driveAxis() {
    let a = 0;
    if (this.held('KeyA') || this.held('ArrowLeft')) a -= 1;
    if (this.held('KeyD') || this.held('ArrowRight')) a += 1;
    return a;
  }

  /** Clear edge-triggered state at the end of each frame. */
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
    this.anyKey = false;
  }

  // --- scripted input for selftest / shots (no real keyboard needed) ---
  press(code) { this.pressed.add(code); this.keys.add(code); }
  release(code) { this.keys.delete(code); }
  clearAll() { this.keys.clear(); this.pressed.clear(); }
}
