// petrock core: gesture, physics, pupils, mood, lines, name, storage record
// pure, no DOM: imported by app.js in browser and test.mjs in node

// calibration knobs; px values for a 200px-wide rock, callers pass s = rockWidth / 200
export const TUNING = {
  TAP_MS: 200, TAP_PX: 8, LIFT_PX: 16, HOLD_MS: 250, PET_PX: 20, PET_RATIO: 1.5,
  STROKE_MIN_PX: 24, REVERSE_PX: 4, STROKE_FAST: 900, MASH_RATE: 5,
  GRAVITY: 2400, RESTITUTION: 0.35, FLOOR_FRICTION: 6, REST_V: 40, MAX_DT: 1 / 30,
  THROW_WINDOW_MS: 80, THROW_MAX: 4000, LAND_SOFT: 600, LAND_HARD: 1600,
  EYE_K: 60, EYE_C: 6, EYE_BOUNCE: 0.5, GRAVITY_EYE: 120, EYE_ACCEL: 0.1,
  IRRITATION_DECAY: 8, SLEEPY_MS: 25000, ASLEEP_MS: 60000,
};
const T = TUNING;
const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

// ---- gesture

// splits horizontal movement into strokes at direction reversals; REVERSE_PX hysteresis ignores jitter
export class Strokes {
  constructor(s = 1) { this.s = s; this.reset(); }
  reset() { this.dir = 0; this.anchor = null; }
  push(x, t) {
    if (this.anchor === null) { this.anchor = this.ext = x; this.ta = this.te = t; return null; }
    if (!this.dir) {
      if (Math.abs(x - this.anchor) >= T.REVERSE_PX * this.s) { this.dir = Math.sign(x - this.anchor); this.ext = x; this.te = t; }
      return null;
    }
    if ((x - this.ext) * this.dir > 0) { this.ext = x; this.te = t; return null; }
    if ((this.ext - x) * this.dir < T.REVERSE_PX * this.s) return null;
    const out = this.#segment();
    this.anchor = this.ext; this.ta = this.te; this.dir = -this.dir; this.ext = x; this.te = t;
    return out;
  }
  // final segment on release; hover petting skips this so one pass over rock is not a pet
  end() { const out = this.dir ? this.#segment() : null; this.reset(); return out; }
  #segment() {
    const len = Math.abs(this.ext - this.anchor);
    if (len < T.STROKE_MIN_PX * this.s) return null;
    return { type: 'stroke', speed: (len / this.s) / Math.max(this.te - this.ta, 1) * 1000 };
  }
}

// classifies one pointer press on the rock as poke, lift or pet; events: poke, grab, stroke{speed}, release{vx,vy}
export class Gesture {
  constructor(s = 1) { this.s = s; this.mode = 'idle'; this.strokes = new Strokes(s); this.samples = []; }
  down(x, y, t) {
    this.mode = 'pending'; this.x0 = x; this.y0 = y; this.t0 = t;
    this.samples = [{ x, y, t }]; this.strokes.reset(); this.strokes.push(x, t);
    return [];
  }
  move(x, y, t) {
    if (this.mode === 'idle') return [];
    this.samples.push({ x, y, t });
    if (this.samples.length > 32) this.samples.shift();
    if (this.mode === 'pending') {
      const dx = x - this.x0, dy = y - this.y0, sideways = Math.abs(dx) > T.PET_RATIO * Math.abs(dy);
      this.strokes.push(x, t);
      // mostly sideways = petting; any other travel past LIFT_PX picks it up
      if (sideways && Math.abs(dx) >= T.PET_PX * this.s) this.mode = 'pet';
      else if (!sideways && Math.hypot(dx, dy) >= T.LIFT_PX * this.s) { this.mode = 'lift'; return [{ type: 'grab' }]; }
      return [];
    }
    if (this.mode === 'pet') { const e = this.strokes.push(x, t); return e ? [e] : []; }
    return [];
  }
  // call every frame: still press held HOLD_MS lifts
  tick(t) {
    if (this.mode !== 'pending' || t - this.t0 < T.HOLD_MS) return [];
    const last = this.samples[this.samples.length - 1];
    if (Math.hypot(last.x - this.x0, last.y - this.y0) >= T.TAP_PX * this.s) return [];
    this.mode = 'lift';
    return [{ type: 'grab' }];
  }
  up(x, y, t) {
    const mode = this.mode;
    this.mode = 'idle';
    if (mode === 'pending') {
      const quick = t - this.t0 <= T.TAP_MS, still = Math.hypot(x - this.x0, y - this.y0) < T.TAP_PX * this.s;
      return quick && still ? [{ type: 'poke' }] : [];
    }
    if (mode === 'pet') { this.strokes.push(x, t); const e = this.strokes.end(); return e ? [e] : []; }
    if (mode === 'lift') { this.samples.push({ x, y, t }); return [{ type: 'release', ...this.#velocity(t) }]; }
    return [];
  }
  cancel() {
    const mode = this.mode;
    this.mode = 'idle';
    return mode === 'lift' ? [{ type: 'release', vx: 0, vy: 0 }] : [];
  }
  #velocity(t) {
    const recent = this.samples.filter(p => t - p.t <= T.THROW_WINDOW_MS);
    if (recent.length < 2) return { vx: 0, vy: 0 };
    const a = recent[0], b = recent[recent.length - 1], dt = Math.max(b.t - a.t, 1) / 1000;
    let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
    const max = T.THROW_MAX * this.s, v = Math.hypot(vx, vy);
    if (v > max) { vx *= max / v; vy *= max / v; }
    return { vx, vy };
  }
}

