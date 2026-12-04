// petrock core: gesture, physics, pupils, mood, lines, name, storage record, stats, rock drawing
// pure, no DOM: imported by app.js in browser and test.mjs in node

// calibration knobs; px values for a 200px-wide rock, callers pass s = rockWidth / 200
export const TUNING = {
  TAP_MS: 250, TAP_PX: 8, LIFT_PX: 16, HOLD_MS: 250, PET_PX: 20, PET_RATIO: 1.5,
  STROKE_MIN_PX: 24, REVERSE_PX: 4, STROKE_FAST: 900, MASH_RATE: 5,
  GRAVITY: 2400, RESTITUTION: 0.35, FLOOR_FRICTION: 6, REST_V: 40, MAX_DT: 1 / 30,
  THROW_WINDOW_MS: 80, THROW_MAX: 4000, LAND_SOFT: 600, LAND_HARD: 1600,
  EYE_K: 60, EYE_C: 6, EYE_BOUNCE: 0.5, GRAVITY_EYE: 120, EYE_ACCEL: 0.1,
  IRRITATION_DECAY: 8, SLEEPY_MS: 25000, ASLEEP_MS: 60000, HELD_LONG_MS: 4000, HELD_IRRITATION: 11,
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
      if (Math.abs(x - this.anchor) >= T.REVERSE_PX * this.s) {
        this.dir = Math.sign(x - this.anchor); this.ext = x; this.te = t;
      }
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
    this.rest = { x, y, t }; this.hold = t; this.rubbed = false;
    this.leg = { dir: 0, x, y, ext: x, ey: y }; // sideways leg in progress: start, direction, farthest point
    this.samples = [{ x, y, t }]; this.strokes.reset(); this.strokes.push(x, t);
    return [];
  }
  move(x, y, t) {
    if (this.mode === 'idle') return [];
    this.samples.push({ x, y, t });
    if (this.samples.length > 32) this.samples.shift();
    if (this.mode === 'pending') {
      const dx = x - this.x0, dy = y - this.y0, sideways = Math.abs(dx) > T.PET_RATIO * Math.abs(dy);
      const tap = T.TAP_PX * this.s;
      // a full stroke before PET_PX is a small rub, not a hold
      const e = this.strokes.push(x, t);
      if (e) { this.mode = 'pet'; return [e]; }
      // rest point: where press last settled; drift under TAP_PX keeps it, and the hold clock starts there
      if (Math.hypot(x - this.rest.x, y - this.rest.y) >= tap) { this.rest = { x, y, t }; this.hold = t; }
      this.#leg(x, y, t, tap);
      // mostly sideways = petting; any other travel past LIFT_PX picks it up
      if (sideways && Math.abs(dx) >= T.PET_PX * this.s) this.mode = 'pet';
      else if (!sideways && Math.hypot(dx, dy) >= T.LIFT_PX * this.s) { this.mode = 'lift'; return [{ type: 'grab' }]; }
      return [];
    }
    if (this.mode === 'pet') { const e = this.strokes.push(x, t); return e ? [e] : []; }
    return [];
  }
  // sideways legs turn at TAP_PX of backtrack, so jitter never turns one
  // a mostly sideways leg >= TAP_PX that turns is a rub (a hold does not double back): press then lifts only by drag
  // pushing a leg further holds the hold clock back (up to HOLD_MS past rest point) so a slow turn has time to show
  #leg(x, y, t, tap) {
    const L = this.leg;
    if (!L.dir) {
      if (Math.abs(x - L.x) >= T.REVERSE_PX * this.s) Object.assign(L, { dir: Math.sign(x - L.x), ext: x, ey: y });
    } else if ((x - L.ext) * L.dir > 0) {
      L.ext = x; L.ey = y; this.hold = Math.max(this.hold, Math.min(t, this.rest.t + T.HOLD_MS));
    } else if ((L.ext - x) * L.dir >= tap) {
      const len = Math.abs(L.ext - L.x);
      if (len >= tap && len > T.PET_RATIO * Math.abs(L.ey - L.y)) this.rubbed = true;
      this.leg = { dir: -L.dir, x: L.ext, y: L.ey, ext: x, ey: y };
      this.rest = { x, y, t }; this.hold = t;
    }
  }
  // call every frame: press held still at its rest point for HOLD_MS (from hold clock) lifts, unless it rubbed
  tick(t) {
    if (this.mode !== 'pending' || this.rubbed || t - this.hold < T.HOLD_MS) return [];
    this.mode = 'lift';
    return [{ type: 'grab' }];
  }
  up(x, y, t) {
    let mode = this.mode;
    this.mode = 'idle';
    if (mode === 'pending') {
      const quick = t - this.t0 <= T.TAP_MS, still = Math.hypot(x - this.x0, y - this.y0) < T.TAP_PX * this.s;
      if (quick && still) return [{ type: 'poke' }];
      if (!this.rubbed) return [];
      mode = 'pet'; // a small rub's last leg can still be a stroke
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
  return Math.hypot(p.vx, p.vy) < 1 && Math.hypot(p.x - ex, p.y - ey) < 0.1;
}

// ---- mood

export const MOOD_WORDS = {
  neutral: 'calm', content: 'content', happy: 'happy', purring: 'purring', annoyed: 'annoyed',
  startled: 'startled', held: 'being held', restless: 'asking to be put down', flying: 'flying', oof: 'winded',
  dizzy: 'dizzy', sleepy: 'sleepy', asleep: 'asleep', greeting: 'glad to see you',
};

export function createMood(now = 0, affection = 0) {
  return {
    affection: clamp(affection), irritation: 0, lastInteraction: now, lastGentle: -Infinity,
    transient: null, until: 0, groggyUntil: 0, held: false, heldSince: 0, flying: false, strokeTimes: [], pokes: [],
  };
}

function setTransient(m, name, ms, now) { m.transient = name; m.until = now + ms; }

// any touch wakes a sleeping rock: startled, then groggy; a held rock is never asleep
function interact(m, now) {
  if (!m.held && now - m.lastInteraction >= T.ASLEEP_MS) {
    setTransient(m, 'startled', 600, now); m.groggyUntil = now + 3600;
  }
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
    case 'grab': interact(m, now); m.held = true; m.heldSince = now; m.flying = false; return 'grab';
    case 'release': interact(m, now); m.held = false; m.flying = true; return 'release';
    case 'land':
      m.flying = false;
      if (e.speed < T.LAND_SOFT) { m.affection = clamp(m.affection + 1); return 'soft'; }
      if (e.speed < T.LAND_HARD) {
        m.irritation = clamp(m.irritation + 10); setTransient(m, 'oof', 1000, now); return 'oof';
      }
      m.irritation = clamp(m.irritation + 25); setTransient(m, 'dizzy', 2500, now);
      return 'dizzy';
    case 'greet': m.lastInteraction = now; setTransient(m, 'greeting', 2500, now); return 'greet';
  }
  return null;
}

// held too long: irritation climbs faster than it decays
const restless = (m, now) => m.held && now - m.heldSince >= T.HELD_LONG_MS;
export function moodTick(m, dtSeconds, now = -Infinity) {
  if (restless(m, now)) m.irritation = clamp(m.irritation + T.HELD_IRRITATION * dtSeconds);
  m.irritation = clamp(m.irritation - T.IRRITATION_DECAY * dtSeconds);
}

// displayed mood, first match wins (spec 5.5)
export function moodOf(m, now) {
  if (m.transient && now < m.until) return m.transient;
  if (m.held) return restless(m, now) ? 'restless' : 'held';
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
  startled: ['!', 'hey'],
  held: ['whoa', 'i can see my spot from here', 'higher than usual'],
  restless: ['hey. put me down.', 'i would like the ground back.', 'rocks go on the floor.', 'down. please.',
    'this is not my spot.'],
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
  const fill = i => pool[i].replaceAll('{name}', () => name || 'rock');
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

// NFC, strip control/format chars (incl. bidi) bar ZWJ/ZWNJ, collapse whitespace, max 24 code points; blank = null
export function sanitizeName(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.normalize('NFC').replace(/(?![\u200C\u200D])\p{C}/gu, '').replace(/\s+/gu, ' ').trim();
  return Array.from(s).slice(0, 24).join('').trim() || null;
}

export const DEFAULTS = Object.freeze({
  v: 1, name: null, seed: 0, pets: 0, lifts: 0, throws: 0, pokes: 0, bumps: 0, naps: 0, longestHold: 0,
  affection: 0, firstSeen: 0, lastSeen: 0, muted: false, namePrompted: false,
});

// never throws; every field validated, bad fields fall back to defaults, unknown version resets
export function parseRecord(text) {
  let o;
  try { o = JSON.parse(text); } catch { return { ...DEFAULTS }; }
  if (!o || typeof o !== 'object' || o.v !== 1) return { ...DEFAULTS };
  const time = v => (Number.isFinite(v) && v >= 0 && v <= 8.64e15 ? v : 0);
  const count = v => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
  return {
    v: 1,
    name: sanitizeName(o.name),
    seed: Number.isInteger(o.seed) && o.seed > 0 && o.seed <= 0xffffffff ? o.seed : 0,
    pets: count(o.pets), lifts: count(o.lifts), throws: count(o.throws), pokes: count(o.pokes),
    bumps: count(o.bumps), naps: count(o.naps), longestHold: count(o.longestHold),
    affection: Number.isFinite(o.affection) ? clamp(o.affection) : 0,
    firstSeen: time(o.firstSeen),
    lastSeen: time(o.lastSeen),
    muted: o.muted === true,
    namePrompted: o.namePrompted === true,
  };
}

// ---- stats

const times = n => `${n} time${n === 1 ? '' : 's'}`;
const FONDNESS = [[60, 'devoted'], [30, 'fond of you'], [15, 'warming up'], [0, 'wary']];

// [label, value] rows for stats panel; nowMs is wall-clock time
export function statRows(rec, affection, nowMs) {
  const days = rec.firstSeen ? Math.floor(Math.max(0, nowMs - rec.firstSeen) / 86400000) : 0;
  return [
    ['together', days ? `${days} day${days === 1 ? '' : 's'}` : 'under a day'],
    ['fondness', FONDNESS.find(([min]) => affection >= min)[1]],
    ['petted', times(rec.pets)],
    ['lifted', times(rec.lifts)],
    ['thrown', times(rec.throws)],
    ['poked', times(rec.pokes)],
    ['hard landings', String(rec.bumps)],
    ['naps', String(rec.naps)],
    ['longest hold', `${Math.round(rec.longestHold / 1000)} s`],
  ];
}

// ---- rock: one per visitor, drawn from a seed

// colours, noise frequency, octaves, bump height, light elevation, speck noise frequency, specks [colour, threshold]
export const STONES = {
  granite: { label: 'granite rock', top: '#c2b8b0', bot: '#857b74', bf: '0.022', oct: 6, bump: 2.4, el: 50, sf: 0.32,
    specks: [['#2b2724', 0.29], ['#efe8e2', 0.73], ['#b08f84', 0.71]] },
  basalt: { label: 'basalt rock', top: '#6d6b69', bot: '#3e3d3c', bf: '0.03', oct: 6, bump: 1.8, el: 56, sf: 0.4,
    specks: [['#1d1c1b', 0.3]] },
  sandstone: { label: 'sandstone rock', top: '#d6bb94', bot: '#a5835e', bf: '0.016 0.028', oct: 5, bump: 1.6, el: 54,
    sf: 0.45, specks: [['#8a6a4a', 0.3]] },
  pebble: { label: 'river pebble', top: '#a9a49d', bot: '#77726c', bf: '0.018', oct: 4, bump: 1.1, el: 60, sf: 0.3,
    specks: [['#55504b', 0.29], ['#e8e4de', 0.73]] },
};

// mulberry32: small seeded PRNG, uniform in [0, 1)
export function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const r2 = v => Math.round(v * 100) / 100;
const bezier = (a, b, c, d, t) => [0, 1].map(i =>
  (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t ** 2 * c[i] + t ** 3 * d[i]);

// seeded rock in 200x160 box, resting on y=156: stone kind, outline path, sampled outline polygon, top edge y,
// two googly eyes {cx, cy, r, p} (eye radius, pupil radius), slightly mismatched like real stick-ons
export function rockShape(seed) {
  const r = rng(seed), kinds = Object.keys(STONES);
  const kind = kinds[Math.floor(r() * kinds.length)];
  const N = 13, ph = [r(), r(), r()].map(v => v * 2 * Math.PI);
  const am = [0.06 + r() * 0.1, 0.03 + r() * 0.06, 0.01 + r() * 0.03], sx = 1 + r() * 0.6, flat = 0.25 + r() * 0.3;
  // lumpy ellipse from a few low harmonics; underside squashed flat so it sits on the floor
  let p = Array.from({ length: N }, (_, i) => {
    const a = (i + (r() - 0.5) * 0.35) / N * 2 * Math.PI;
    const k = (1 + am[0] * Math.sin(2 * a + ph[0]) + am[1] * Math.sin(3 * a + ph[1]) + am[2] * Math.sin(5 * a + ph[2]))
      * (1 + (r() - 0.5) * 0.07);
    const y = Math.sin(a) * k;
    return [Math.cos(a) * k * sx, y > flat ? flat + (y - flat) * 0.3 : y];
  });
  // smooth closed curve through points: catmull-rom as cubic beziers
  const segs = pts => pts.map((b, i) => {
    const a = pts[(i - 1 + N) % N], c = pts[(i + 1) % N], e = pts[(i + 2) % N];
    return [b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6],
      [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6], c];
  });
  const sample = pts => segs(pts).flatMap(([a, b, c, d]) =>
    Array.from({ length: 16 }, (_, j) => bezier(a, b, c, d, j / 16)));
  // fit drawn curve (not just points): centred, bottom on y=156, at most 184 wide and 132 tall
  let q = sample(p);
  const xs = q.map(v => v[0]), ys = q.map(v => v[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(184 / (x1 - x0), 132 / (y1 - y0));
  p = p.map(([x, y]) => [100 + (x - (x0 + x1) / 2) * k, 156 - (y1 - y) * k]);
  q = sample(p);
  const d = `M${p[0].map(r2).join(' ')}`
    + `${segs(p).map(([, b, c, e]) => `C${[b, c, e].map(v => v.map(r2).join(' ')).join(' ')}`).join('')}Z`;
  const top = Math.min(...q.map(v => v[1]));

  // highest outline crossing of a vertical line: top edge at x
  const edge = x => {
    let best = Infinity;
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length];
      if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
        best = Math.min(best, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
      }
    });
    return best;
  };
  // even-odd point-in-polygon test against sampled outline
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const [xi, yi] = q[i], [xj, yj] = q[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  // eye plus its contact shadow lies wholly on stone
  const fits = (cx, cy, rr) => Array.from({ length: 24 }, (_, i) => i / 12 * Math.PI)
    .every(a => inside(cx + Math.cos(a) * (rr + 4), cy + Math.sin(a) * (rr + 4)));
  // highest centre that clears top edge by `gap` and fits; Infinity if it fits nowhere above the floor
  const seat = (cx, rr, gap) => {
    let cy = Math.max(...Array.from({ length: 9 }, (_, i) => {
      const dx = (i / 4 - 1) * rr;
      return edge(cx + dx) + Math.sqrt(rr * rr - dx * dx) + gap;
    }));
    while (cy + rr <= 148 && !fits(cx, cy, rr)) cy += 1;
    return cy + rr <= 148 ? cy : Infinity;
  };
  let ra = 18 + r() * 4, rb = ra - 1 - r() * 3;
  if (r() < 0.5) [ra, rb] = [rb, ra];
  let span = ra + rb + 8 + r() * 8;
  const off = (r() - 0.5) * 8, gap = 6 + r() * 4;
  // narrow or steep-shouldered stones: pull eyes together, then shrink them, until both fit
  let cl, cr, yl, yr;
  for (let tries = 0; ; tries++) {
    cl = 100 - span / 2 + off; cr = cl + span;
    yl = seat(cl, ra, gap); yr = seat(cr, rb, gap);
    if ((yl < Infinity && yr < Infinity) || tries > 80) break;
    if (span > ra + rb + 9) span -= 2;
    else { ra *= 0.95; rb *= 0.95; span = ra + rb + 8; }
  }
  // same height where both still fit there, like a careful sticker job
  const base = Math.max(yl, yr);
  const eyes = [[cl, yl, ra], [cr, yr, rb]].map(([cx, cy, rr]) => {
    const y = fits(cx, base, rr) ? base : cy;
    return { cx: r2(cx), cy: r2(y), r: r2(rr), p: r2(rr * 0.5) };
  });
  return { kind, d, outline: q.map(v => v.map(r2)), top: r2(top), eyes };
}

// standalone svg of stone surface for a kind and seed: gradient, lit fractal noise, mineral specks
export function stoneSVG(kind, seed) {
  const st = STONES[kind], sd = seed % 100000 + 1;
  const specks = st.specks.map(([col, th], i) => {
    const dark = th < 0.5, rgb = [1, 3, 5].map(j => r2(parseInt(col.slice(j, j + 2), 16) / 255));
    return `<feTurbulence type="fractalNoise" baseFrequency="${st.sf}" numOctaves="2" `
      + `seed="${sd + 7 + i}" result="n${i}"/>`
      + `<feColorMatrix in="n${i}" type="matrix" values="0 0 0 0 ${rgb[0]} 0 0 0 0 ${rgb[1]} 0 0 0 0 ${rgb[2]} `
      + `${dark ? -22 : 22} 0 0 0 ${r2(dark ? 22 * th : -22 * th)}" result="c${i}"/>`
      + `<feComposite in="c${i}" in2="${i ? `s${i - 1}` : 'lit'}" operator="over" result="s${i}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="160" viewBox="0 0 200 160">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2=".35" y2="1">`
    + `<stop offset="0" stop-color="${st.top}"/><stop offset="1" stop-color="${st.bot}"/></linearGradient>`
    + `<filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="${st.bf}" numOctaves="${st.oct}" seed="${sd}" result="n"/>`
    + `<feDiffuseLighting in="n" surfaceScale="${st.bump}" lighting-color="#fff" result="l">`
    + `<feDistantLight azimuth="225" elevation="${st.el}"/></feDiffuseLighting>`
    + `<feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="1.18" result="lit"/>${specks}</filter></defs>`
    + `<rect width="200" height="160" fill="url(#g)" filter="url(#f)"/></svg>`;
}

// inner svg markup; stone image fills body and lids, so lids are the same rock
// app.js moves groups with ids pupil-l/pupil-r; presentation attributes only, no style attributes (CSP)
export function rockMarkup(shape, stoneHref) {
  const { d, eyes, kind } = shape;
  const eye = ({ cx, cy, r, p }, side) => {
    const at = (deg, rr) => [cx + Math.cos(deg * Math.PI / 180) * rr, cy + Math.sin(deg * Math.PI / 180) * rr].map(r2);
    const [h0, h1] = [at(195, r * 0.76), at(262, r * 0.76)], glint = at(-34, r * 0.6), rl = r * 1.25;
    return `<g class="eye eye-${side}">`
      + `<circle fill="url(#eye-shadow)" cx="${r2(cx + 1.5)}" cy="${r2(cy + 2.5)}" r="${r2(r + 2.5)}"/>`
      + `<circle fill="url(#paper)" cx="${cx}" cy="${cy}" r="${r}"/>`
      + `<g id="pupil-${side}">`
      + `<circle fill="url(#pupil-shadow)" cx="${r2(cx + 1)}" cy="${r2(cy + 2)}" r="${r2(p + 2)}"/>`
      + `<circle fill="#121212" cx="${cx}" cy="${cy}" r="${p}"/></g>`
      + `<clipPath id="clip-${side}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`
      + `<g clip-path="url(#clip-${side})">`
      + `<g class="lid">`
      + `<rect fill="url(#stone)" x="${r2(cx - r)}" y="${r2(cy - 3 * r)}" width="${r2(2 * r)}" height="${r2(2 * r)}"/>`
      + `<rect fill="#000" fill-opacity=".14" `
      + `x="${r2(cx - r)}" y="${r2(cy - 3 * r)}" width="${r2(2 * r)}" height="${r2(2 * r)}"/>`
      + `<path stroke="#000" stroke-opacity=".6" stroke-width="2" d="M${r2(cx - r)} ${r2(cy - r)}H${r2(cx + r)}"/></g>`
      + `<g class="low"><circle fill="url(#stone)" cx="${cx}" cy="${r2(cy + r + rl)}" r="${r2(rl)}"/>`
      + `<circle fill="#000" fill-opacity=".1" stroke="#000" stroke-opacity=".45" stroke-width="1.4" `
      + `cx="${cx}" cy="${r2(cy + r + rl)}" r="${r2(rl)}"/></g></g>`
      + `<circle fill="none" stroke="#000" stroke-opacity=".22" stroke-width="1.2" `
      + `cx="${cx}" cy="${cy}" r="${r2(r - 0.5)}"/>`
      + `<circle fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".8" `
      + `cx="${cx}" cy="${cy}" r="${r2(r - 1.6)}"/>`
      + `<path fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="${r2(r * 0.13)}" stroke-linecap="round" `
      + `d="M${h0.join(' ')}A${r2(r * 0.76)} ${r2(r * 0.76)} 0 0 1 ${h1.join(' ')}"/>`
      + `<circle fill="#fff" fill-opacity=".85" cx="${glint[0]}" cy="${glint[1]}" r="${r2(r * 0.07)}"/></g>`;
  };
  return '<defs>'
    + '<pattern id="stone" patternUnits="userSpaceOnUse" width="200" height="160">'
    + `<image id="stone-img" width="200" height="160" preserveAspectRatio="none" href="${stoneHref}"/></pattern>`
    + '<radialGradient id="shade" cx=".35" cy=".25" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".22"/>'
    + '<stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/>'
    + '</radialGradient>'
    + '<radialGradient id="paper" cx=".42" cy=".38" r=".65">'
    + '<stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#dcdcdc"/></radialGradient>'
    + '<radialGradient id="eye-shadow">'
    + '<stop offset=".75" stop-opacity=".4"/><stop offset="1" stop-opacity="0"/></radialGradient>'
    + '<radialGradient id="pupil-shadow">'
    + '<stop offset=".6" stop-opacity=".25"/><stop offset="1" stop-opacity="0"/></radialGradient>'
    + '</defs>'
    + `<path fill="${STONES[kind].bot}" d="${d}"/><path fill="url(#stone)" d="${d}"/>`
    + `<path fill="url(#shade)" stroke="#000" stroke-opacity=".18" d="${d}"/>`
    + eye(eyes[0], 'l') + eye(eyes[1], 'r');
}
