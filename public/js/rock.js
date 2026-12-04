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

// ---- mood

export const MOOD_WORDS = {
  neutral: 'calm', content: 'content', happy: 'happy', purring: 'purring', annoyed: 'annoyed',
  startled: 'startled', held: 'being held', flying: 'flying', oof: 'winded', dizzy: 'dizzy',
  sleepy: 'sleepy', asleep: 'asleep', greeting: 'glad to see you',
};

export function createMood(now = 0, affection = 0) {
  return {
    affection: clamp(affection), irritation: 0, lastInteraction: now, lastGentle: -Infinity,
    transient: null, until: 0, groggyUntil: 0, held: false, flying: false, strokeTimes: [], pokes: [],
  };
}

function setTransient(m, name, ms, now) { m.transient = name; m.until = now + ms; }

// any touch wakes a sleeping rock: startled, then groggy
function interact(m, now) {
  if (now - m.lastInteraction >= T.ASLEEP_MS) { setTransient(m, 'startled', 600, now); m.groggyUntil = now + 3600; }
  m.lastInteraction = now;
}

// applies one event; returns its class: gentle|mash|poke|grab|release|soft|oof|dizzy|greet, or null
export function moodEvent(m, e, now) {
  switch (e.type) {
    case 'stroke': {
      interact(m, now);
      m.strokeTimes = m.strokeTimes.filter(t => now - t < 1000);
      m.strokeTimes.push(now);
      if (e.speed >= T.STROKE_FAST || m.strokeTimes.length > T.MASH_RATE) {
        m.irritation = clamp(m.irritation + 12); m.affection = clamp(m.affection + 0.5);
        return 'mash';
      }
      m.affection = clamp(m.affection + 4); m.irritation = clamp(m.irritation - 2); m.lastGentle = now;
      return 'gentle';
    }
    case 'poke':
      interact(m, now);
      m.pokes = m.pokes.filter(t => now - t < 2000);
      m.pokes.push(now);
      m.irritation = clamp(m.irritation + 6);
      if (m.pokes.length >= 3) { m.irritation = clamp(m.irritation + 20); m.pokes = []; }
      setTransient(m, 'startled', 600, now);
      return 'poke';
    case 'grab': interact(m, now); m.held = true; m.flying = false; return 'grab';
    case 'release': interact(m, now); m.held = false; m.flying = true; return 'release';
    case 'land':
      m.flying = false;
      if (e.speed < T.LAND_SOFT) { m.affection = clamp(m.affection + 1); return 'soft'; }
      if (e.speed < T.LAND_HARD) { m.irritation = clamp(m.irritation + 10); setTransient(m, 'oof', 1000, now); return 'oof'; }
      m.irritation = clamp(m.irritation + 25); setTransient(m, 'dizzy', 2500, now);
      return 'dizzy';
    case 'greet': m.lastInteraction = now; setTransient(m, 'greeting', 2500, now); return 'greet';
  }
  return null;
}

export function moodTick(m, dtSeconds) { m.irritation = clamp(m.irritation - T.IRRITATION_DECAY * dtSeconds); }

// displayed mood, first match wins (spec 5.5)
export function moodOf(m, now) {
  if (m.transient && now < m.until) return m.transient;
  if (m.held) return 'held';
  if (m.flying) return 'flying';
  const idle = now - m.lastInteraction;
  if (idle >= T.ASLEEP_MS) return 'asleep';
  if (idle >= T.SLEEPY_MS || now < m.groggyUntil) return 'sleepy';
  if (m.irritation >= 50) return 'annoyed';
  if (now - m.lastGentle <= 1500 && m.affection >= 40) return 'purring';
  if (m.affection >= 60) return 'happy';
  if (m.affection >= 30) return 'content';
  return 'neutral';
}

// persisted affection halves every 48h away
export function decayAffection(a, msAway) { return clamp(a * 0.5 ** (Math.max(0, msAway) / 172800000)); }

// ---- lines

export const LINES = {
  content: ['this is fine.', 'rock solid.', 'nice weather for sitting.'],
  happy: ['{name} is pleased.', 'good human.', 'warm hands.'],
  purring: ['prrr', 'more of that', '{name} approves', 'yes. there.'],
  annoyed: ['gently.', 'i am a rock, not a drum', 'personal space.', 'hm.'],
  startled: ['!', 'hey', 'was napping'],
  held: ['whoa', 'i can see my spot from here', "put me down. or don't."],
  oof: ['oof', 'floor: confirmed'],
  dizzy: ['which way is down', 'i saw bedrock', 'two of you'],
  sleepy: ['*yawn*', 'heavy eyelids'],
  asleep: ['zz', 'zzz'],
  greeting: ['you came back.', "oh. it's you. good.", 'i kept your spot warm.'],
};

// random line for mood, never same as last; null if mood has no lines
export function pickLine(mood, name, rand = Math.random, last = null) {
  const pool = LINES[mood];
  if (!pool) return null;
  const fill = i => pool[i].replaceAll('{name}', name || 'rock');
  let i = Math.floor(rand() * pool.length);
  if (pool.length > 1 && fill(i) === last) i = (i + 1) % pool.length;
  return fill(i);
}

export function greetingLine(msAway, name, rand = Math.random) {
  const days = Math.floor(msAway / 86400000);
  if (days >= 2) return `it's been ${days} days. i didn't move.`;
  if (days === 1) return "it's been a day. i didn't move.";
  return pickLine('greeting', name, rand);
}


// ---- name and storage record

// NFC, strip control/format chars (incl. bidi overrides), collapse whitespace, max 24 code points; blank = null
export function sanitizeName(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.normalize('NFC').replace(/\p{C}/gu, '').replace(/\s+/gu, ' ').trim();
  return Array.from(s).slice(0, 24).join('').trim() || null;
}

export const DEFAULTS = Object.freeze({
  v: 1, name: null, pets: 0, affection: 0, firstSeen: 0, lastSeen: 0, muted: false, namePrompted: false,
});

// never throws; every field validated, bad fields fall back to defaults, unknown version resets
export function parseRecord(text) {
  let o;
  try { o = JSON.parse(text); } catch { return { ...DEFAULTS }; }
  if (!o || typeof o !== 'object' || o.v !== 1) return { ...DEFAULTS };
  const time = v => (Number.isFinite(v) && v >= 0 && v <= 8.64e15 ? v : 0);
  return {
    v: 1,
    name: sanitizeName(o.name),
    pets: Number.isSafeInteger(o.pets) && o.pets >= 0 ? o.pets : 0,
    affection: Number.isFinite(o.affection) ? clamp(o.affection) : 0,
    firstSeen: time(o.firstSeen),
    lastSeen: time(o.lastSeen),
    muted: o.muted === true,
    namePrompted: o.namePrompted === true,
  };
}
