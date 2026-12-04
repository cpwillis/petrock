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

// ---- rock body

export function createBody(x, y) { return { x, y, vx: 0, vy: 0, held: false, resting: true, landed: true }; }

export function release(b, vx, vy) { b.held = false; b.resting = false; b.landed = false; b.vx = vx; b.vy = vy; }

// bounds limit rock centre: { minX, maxX, minY, maxY }, maxY = resting on floor
// returns first floor-contact speed after a release (normalised to a 200px rock), else null
export function stepBody(b, dt, bounds, s = 1, reduced = false) {
  if (b.held || b.resting) return null;
  dt = Math.min(dt, T.MAX_DT);
  const r = reduced ? 0 : T.RESTITUTION;
  b.vy += T.GRAVITY * s * dt;
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.x < bounds.minX) { b.x = bounds.minX; b.vx = Math.abs(b.vx) * r; }
  else if (b.x > bounds.maxX) { b.x = bounds.maxX; b.vx = -Math.abs(b.vx) * r; }
  if (b.y < bounds.minY) { b.y = bounds.minY; b.vy = Math.abs(b.vy) * r; }
  let landing = null;
  if (b.y >= bounds.maxY) {
    b.y = bounds.maxY;
    if (b.vy > 0) {
      if (!b.landed) { b.landed = true; landing = b.vy / s; }
      b.vy = -b.vy * r;
      if (-b.vy < T.REST_V * s) b.vy = 0;
    }
    if (b.vy === 0) {
      b.vx *= Math.exp(-T.FLOOR_FRICTION * dt);
      if (Math.abs(b.vx) < T.REST_V * s) { b.vx = 0; b.resting = true; }
    }
  }
  return landing;
}

// ---- pupils (svg units, viewBox 200 wide)

// k, R: spring and radius of last stepPupil, so pupilSettled(p, target) finds the same rest point
export function createPupil() { return { x: 0, y: 0, vx: 0, vy: 0, k: T.EYE_K, R: Infinity }; }

// damped spring toward target inside circle of radius R; accel = rock's acceleration in svg units/s²
export function stepPupil(p, dt, R, target = { x: 0, y: 0 }, accel = { x: 0, y: 0 }, reduced = false) {
  dt = Math.min(dt, T.MAX_DT);
  const k = reduced ? T.EYE_K * 2 : T.EYE_K, c = reduced ? T.EYE_C * 4 : T.EYE_C;
  p.k = k; p.R = R;
  const ax = -k * (p.x - target.x) - c * p.vx - accel.x * T.EYE_ACCEL;
  const ay = -k * (p.y - target.y) - c * p.vy - accel.y * T.EYE_ACCEL + T.GRAVITY_EYE;
  p.vx += ax * dt; p.vy += ay * dt;
  p.x += p.vx * dt; p.y += p.vy * dt;
  const d = Math.hypot(p.x, p.y);
  if (d > R) {
    const nx = p.x / d, ny = p.y / d, vr = p.vx * nx + p.vy * ny;
    p.x = nx * R; p.y = ny * R;
    if (vr > 0) { p.vx -= (1 + T.EYE_BOUNCE) * vr * nx; p.vy -= (1 + T.EYE_BOUNCE) * vr * ny; }
  }
  return p;
}

// at rest: slow and at last stepPupil's rest point (its k; pulled onto rim when gravity sag leaves its R)
export function pupilSettled(p, target = { x: 0, y: 0 }) {
  const { k, R } = p;
  let ex = target.x, ey = target.y + T.GRAVITY_EYE / k;
  const d = Math.hypot(ex, ey);
  if (d > R) { ex *= R / d; ey *= R / d; }
  return Math.hypot(p.vx, p.vy) < 0.5 && Math.hypot(p.x - ex, p.y - ey) < 0.1;
}

