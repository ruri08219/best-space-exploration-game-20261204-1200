// random.js — deterministic seeded RNG (mulberry32) and helpers.
// Every random decision in the game flows from a single seeded stream so
// that ?seed=N always reproduces the same world, terrain and sites.
'use strict';

/**
 * Create a mulberry32 PRNG from an integer seed.
 * @param {number} seed
 * @returns {function(): number} function returning [0, 1)
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hash a string into a 32-bit unsigned integer seed.
 * @param {string} str
 * @returns {number}
 */
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * A small convenience wrapper around a PRNG with the helpers the game uses.
 */
export class RNG {
  /**
   * @param {number} seed
   */
  constructor(seed) {
    this.next = mulberry32(seed);
  }

  /** Float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** Integer in [min, max] inclusive. */
  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  /** Pick one element from an array. */
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** True with probability p (0..1). */
  chance(p) {
    return this.next() < p;
  }

  /** Smooth 1-D value noise in [0,1] from layered sines driven by the stream. */
  makeNoise(octaves, baseFreq) {
    const amps = [];
    const freqs = [];
    const phases = [];
    for (let i = 0; i < octaves; i++) {
      amps.push(1 / Math.pow(2, i));
      freqs.push(baseFreq * Math.pow(2, i));
      phases.push(this.next() * Math.PI * 2);
    }
    return function (x) {
      let v = 0;
      let total = 0;
      for (let i = 0; i < octaves; i++) {
        v += amps[i] * Math.sin(x * freqs[i] + phases[i]);
        total += amps[i];
      }
      return v / total; // roughly [-1, 1]
    };
  }
}
