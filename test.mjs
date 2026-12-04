// self-check for pure logic in public/js/rock.js; run: node test.mjs
import assert from 'node:assert/strict';
import * as R from './public/js/rock.js';

process.on('exit', code => { if (code === 0) console.log('ok'); });
const types = evs => evs.map(e => e.type);

// feeds points as pointer moves every `step` ms after a down at the first point; collects events
function drive(g, pts, step = 16) {
  const out = [];
  let t = 0;
  out.push(...g.down(pts[0][0], pts[0][1], t));
  for (const [x, y] of pts.slice(1)) { t += step; out.push(...g.tick(t), ...g.move(x, y, t)); }
  return { out, t };
}

// horizontal zig-zag between a and b, `legs` legs, stepPx per sample, at y=100
function zigzag(a, b, legs, stepPx) {
  const pts = [[a, 100]];
  for (let l = 0; l < legs; l++) {
    const dir = Math.sign(b - a);
    for (let x = a + dir * stepPx; dir > 0 ? x <= b : x >= b; x += dir * stepPx) pts.push([x, 100]);
    [a, b] = [b, a];
  }
  return pts;
}

// ---- gesture
{
  const { TUNING, Strokes, Gesture } = R;
  {
    const g = new Gesture(1);
    g.down(100, 100, 0);
    assert.deepEqual(types(g.up(101, 100, 120)), ['poke'], 'quick still press is a poke');
  }
  {
    const g = new Gesture(1);
    g.down(100, 100, 0);
    assert.deepEqual(types(g.up(101, 100, 400)), [], 'slow release is not a poke');
    const g2 = new Gesture(1);
    g2.down(100, 100, 0);
    assert.deepEqual(types(g2.up(101, 100, TUNING.HOLD_MS)), ['poke'], 'no dead zone before a hold lifts');
  }
  {
    const g = new Gesture(1);
    g.down(100, 100, 0);
    assert.deepEqual(types(g.tick(100)), [], 'no lift before HOLD_MS');
    assert.deepEqual(types(g.tick(260)), ['grab'], 'still hold lifts');
    assert.equal(g.up(100, 100, 300)[0].type, 'release');
  }
  {
    const g = new Gesture(1);
    const { out } = drive(g, [[100, 100], [100, 95], [101, 88], [101, 80]]);
    assert.deepEqual(types(out), ['grab'], 'upward drag lifts');
    assert.equal(g.mode, 'lift');
  }
  {
    const g = new Gesture(1);
    assert.deepEqual(types(drive(g, [[100, 100], [130, 70]]).out), ['grab'], 'one fast diagonal move lifts');
    const g2 = new Gesture(1);
    assert.deepEqual(types(drive(g2, [[100, 100], [100, 130]]).out), ['grab'], 'downward drag lifts too');
    const g3 = new Gesture(1);
    drive(g3, [[100, 100], [117, 102]]);
    assert.equal(g3.mode, 'pending', 'short sideways move waits for PET_PX');
    const g4 = new Gesture(1);
    g4.down(100, 100, 0);
    g4.move(110, 100, 30);
    assert.deepEqual([types(g4.tick(200)), types(g4.tick(290))], [[], ['grab']], 'offset hold lifts');
    const g5 = new Gesture(1);
    const { out } = drive(g5, [[100, 100], ...zigzag(85, 115, 6, 10)]);
    assert.ok(out.length && out.every(e => e.type === 'stroke'), 'small centred rub pets, not lifts');
    // sine rub about the press point: amplitude a, period ms, n samples 16 ms apart
    const sine = (a, ms, n = 80) =>
      Array.from({ length: n }, (_, i) => [100 + a * Math.sin(i * 16 / ms * 2 * Math.PI), 100]);
    const g6 = new Gesture(1); // slow at each turn, never PET_PX from the press
    const d6 = drive(g6, sine(12, 1000));
    assert.ok(!types(d6.out).includes('grab') && !g6.tick(d6.t + 1000).length, 'slow small rub does not lift');
    const g6b = new Gesture(1); // centred: no turn is TAP_PX from the press, legs are twice that
    const d6b = drive(g6b, sine(7, 333));
    assert.ok(!types(d6b.out).includes('grab') && !g6b.tick(d6b.t + 1000).length, 'centred small rub does not lift');
    const g6c = new Gesture(1);
    drive(g6c, [[100, 100], ...sine(12, 1000, 40), [100, 90], [100, 80]]);
    assert.equal(g6c.mode, 'lift', 'a rub can still be dragged up');
    const g6d = new Gesture(1);
    g6d.down(100, 100, 0); g6d.move(109, 100, 60); g6d.move(100, 100, 120);
    assert.deepEqual(types(g6d.up(100, 100, 180)), ['poke'], 'quick tap with a sideways roll pokes');
    const g6e = new Gesture(1); // diagonal out and back is not a rub: a hold still lifts
    const d6e = drive(g6e, [[100, 100], [104, 96], [109, 91], [104, 96], [100, 100], [100, 100]]);
    assert.deepEqual(types([...d6e.out, ...g6e.tick(d6e.t + 300)]), ['grab'], 'diagonal wobble then hold lifts');
    const g7 = new Gesture(1);
    const jitter = Array.from({ length: 40 }, (_, i) => [110 + (i % 2 ? 2 : -2), 100]);
    assert.ok(types(drive(g7, [[100, 100], [110, 100], ...jitter]).out).includes('grab'), 'drift then jitter lifts');
    const g8 = new Gesture(1);
    const hook = [[100, 100], [108, 97], [104, 90], [100, 86], [99, 80]];
    assert.deepEqual(types(drive(g8, hook).out), ['grab'], 'hooked upward drag lifts');
  }
  {
    const g = new Gesture(2);
    drive(g, [[100, 100], [100, 90], [100, 80]]);
    assert.equal(g.mode, 'pending', 'thresholds scale with rock size');
  }
  {
    const g = new Gesture(1);
    const { out, t } = drive(g, zigzag(100, 160, 4, 10));
    const strokes = [...out, ...g.up(100, 100, t + 16)].filter(e => e.type === 'stroke');
    assert.equal(strokes.length, 4, 'four legs, four strokes');
    for (const s of strokes) assert.ok(s.speed > 500 && s.speed < 700, `gentle speed ${s.speed}`);
  }
  {
    const g = new Gesture(1);
    const { out } = drive(g, zigzag(100, 160, 3, 30));
    assert.ok(out.some(e => e.type === 'stroke' && e.speed > TUNING.STROKE_FAST), 'fast rub reads as fast');
  }
  {
    const s = new Strokes(1);
    let n = 0;
    for (let i = 0; i < 40; i++) if (s.push(100 + (i % 2 ? 2 : -2), i * 16)) n++;
    assert.equal(n, 0, 'jitter is not a stroke');
    s.reset();
    const xs = [100, 110, 120, 130, 129, 140, 150, 160, 150, 140];
    const out = xs.map((x, i) => s.push(x, i * 16)).filter(Boolean);
    assert.equal(out.length, 1, '1px backtrack does not split a stroke');
  }
  {
    const g = new Gesture(1);
    const { t } = drive(g, [[100, 100], [100, 80], [120, 80], [140, 80], [160, 80], [180, 80]]);
    const [r] = g.up(200, 80, t + 16);
    assert.equal(r.type, 'release');
    assert.ok(r.vx > 1000 && r.vx < 1400 && Math.abs(r.vy) < 1, `throw velocity ${r.vx},${r.vy}`);
    const g2 = new Gesture(1);
    const d2 = drive(g2, [[100, 100], [100, 80], [300, 80], [500, 80]]);
    const [r2] = g2.up(700, 80, d2.t + 16);
    assert.ok(Math.abs(Math.hypot(r2.vx, r2.vy) - TUNING.THROW_MAX) < 1e-6, 'throw is capped');
    const g3 = new Gesture(1);
    drive(g3, [[100, 100], [100, 80]]);
    assert.deepEqual(g3.cancel(), [{ type: 'release', vx: 0, vy: 0 }], 'cancel drops in place');
  }
}

// ---- body
{
  const { TUNING, createBody, release, stepBody } = R;
  const bounds = { minX: 50, maxX: 750, minY: 40, maxY: 400 };
  {
    const b = createBody(400, 100);
    release(b, 0, 0);
    const landings = [];
    let peakAfter = Infinity, landed = false;
    for (let i = 0; i < 180; i++) {
      const l = stepBody(b, 1 / 60, bounds);
      if (l !== null) { landings.push(l); landed = true; }
      if (landed) peakAfter = Math.min(peakAfter, b.y);
    }
    assert.equal(landings.length, 1, 'landing reported once');
    assert.ok(Math.abs(landings[0] - Math.sqrt(2 * TUNING.GRAVITY * 300)) < 80, `impact ${landings[0]}`);
    assert.ok(peakAfter > 100, 'bounce lower than the drop');
    assert.ok(b.resting && b.y === bounds.maxY, 'comes to rest on the floor within 3s');
  }
  {
    const b = createBody(400, 200);
    release(b, 1e5, -1e5);
    for (let i = 0; i < 50; i++) {
      stepBody(b, 1, bounds);
      assert.ok(b.x >= bounds.minX && b.x <= bounds.maxX && b.y >= bounds.minY && b.y <= bounds.maxY,
        'stays in bounds');
    }
  }
  {
    const c = createBody(400, 100);
    release(c, 0, 0);
    stepBody(c, 1, bounds);
    assert.ok(Math.abs(c.vy - TUNING.GRAVITY * TUNING.MAX_DT) < 1e-9, 'a 1 s dt is clamped');
  }
  {
    const b = createBody(400, 100);
    release(b, 0, 0);
    let l = null;
    for (let i = 0; i < 120 && l === null; i++) l = stepBody(b, 1 / 60, bounds, 1, true);
    stepBody(b, 1 / 60, bounds, 1, true);
    assert.ok(b.resting, 'reduced motion: no bounce');
  }
}

// ---- pupils
{
  const { TUNING, createPupil, stepPupil, pupilSettled } = R;
  {
    const p = createPupil();
    for (let i = 0; i < 100; i++) {
      stepPupil(p, 1 / 60, 10, { x: 0, y: 0 }, { x: (i % 2 ? 1 : -1) * 1e6, y: 1e6 });
      assert.ok(Math.hypot(p.x, p.y) <= 10 + 1e-9, 'pupil stays in the eye');
    }
    for (let i = 0; i < 300; i++) stepPupil(p, 1 / 60, 10);
    assert.ok(Math.abs(p.x) < 0.1 && Math.abs(p.y - TUNING.GRAVITY_EYE / TUNING.EYE_K) < 0.2,
      `settles low ${p.x},${p.y}`);
    assert.ok(pupilSettled(p));
  }
  // reduced motion rests higher (stiffer spring); low target pins pupil on rim; both must still settle,
  // via the two-arg call app.js makes: pupilSettled picks up k and R from the last stepPupil; small eye at 30 fps too
  for (const [target, R, reduced, dt = 1 / 60] of [
    [{ x: 0, y: 0 }, 10.5, true], [{ x: 0, y: 0.6 * 10.5 }, 10.5, true],
    [{ x: 0, y: 0.85 * 10.5 }, 10.5, false], [{ x: 0, y: 0.85 * 9.5 }, 9.5, false],
    [{ x: 0, y: 0.85 * 6 }, 6, false, 1 / 30],
  ]) {
    const p = createPupil();
    let i = 0;
    for (; i < 600 && !pupilSettled(p, target); i++) stepPupil(p, dt, R, target, undefined, reduced);
    assert.ok(i < 600, `settles target ${target.y} R ${R} reduced ${reduced} dt ${dt}`);
  }
}

// ---- mood
{
  const { createMood, moodEvent, moodTick, moodOf, decayAffection } = R;
  {
    const m = createMood(0);
    let t = 0;
    for (let i = 0; i < 10; i++) { t += 300; assert.equal(moodEvent(m, { type: 'stroke', speed: 500 }, t), 'gentle'); }
    assert.equal(moodOf(m, t), 'purring', '10 gentle strokes purr');
    assert.equal(moodOf(m, t + 2000), 'content', 'purr stops when stroking stops');
  }
  {
    const m = createMood(0);
    for (let i = 0; i < 6; i++) moodEvent(m, { type: 'stroke', speed: 2000 }, 100 + i * 50);
    assert.equal(moodOf(m, 500), 'annoyed', 'mashing annoys');
    for (let i = 0; i < 4; i++) moodTick(m, 1);
    assert.notEqual(moodOf(m, 500), 'annoyed', 'irritation decays');
  }
  {
    const m = createMood(0);
    for (let i = 0; i < 7; i++) moodEvent(m, { type: 'stroke', speed: 500 }, i * 100);
    assert.ok(m.irritation > 0, 'too many strokes per second count as mashing');
  }
  {
    const m = createMood(0);
    moodEvent(m, { type: 'grab' }, 0);
    assert.equal(moodOf(m, 10), 'held');
    moodEvent(m, { type: 'release' }, 20);
    assert.equal(moodOf(m, 30), 'flying');
    assert.equal(moodEvent(m, { type: 'land', speed: 2000 }, 100), 'dizzy');
    assert.equal(moodOf(m, 1000), 'dizzy');
    assert.notEqual(moodOf(m, 2700), 'dizzy', 'dizzy expires');
    assert.equal(moodEvent(m, { type: 'land', speed: 1000 }, 3000), 'oof');
    assert.equal(moodEvent(m, { type: 'land', speed: 100 }, 5000), 'soft');
  }
  {
    const m = createMood(0);
    assert.equal(moodOf(m, 24999), 'neutral');
    assert.equal(moodOf(m, 25000), 'sleepy');
    assert.equal(moodOf(m, 60000), 'asleep');
    moodEvent(m, { type: 'stroke', speed: 500 }, 61000);
    assert.equal(moodOf(m, 61100), 'startled', 'woken rock is startled');
    assert.equal(moodOf(m, 61700), 'sleepy', 'then groggy');
    assert.equal(moodOf(m, 65000), 'neutral');
  }
  {
    const m = createMood(0);
    moodEvent(m, { type: 'grab' }, 0);
    moodEvent(m, { type: 'poke' }, 10);
    assert.equal(moodOf(m, 20), 'startled', 'transient beats held');
    const p = createMood(0);
    for (const t of [0, 500, 1000]) moodEvent(p, { type: 'poke' }, t);
    assert.equal(p.irritation, 38, 'three quick pokes add a penalty');
  }
  {
    const m = createMood(0);
    moodEvent(m, { type: 'grab' }, 0);
    assert.equal(moodOf(m, 3999), 'held');
    assert.equal(moodOf(m, 4000), 'restless', 'held too long asks to be put down');
    moodTick(m, 1, 2000);
    assert.equal(m.irritation, 0, 'no extra irritation before the threshold');
    for (let t = 5000; t <= 21000; t += 1000) moodTick(m, 1, t);
    assert.ok(m.irritation >= 50, 'a long hold builds irritation');
    moodEvent(m, { type: 'release' }, 21500);
    moodEvent(m, { type: 'land', speed: 100 }, 22000);
    assert.equal(moodOf(m, 22100), 'annoyed', 'and it is still annoyed once down');
    const before = m.irritation;
    moodTick(m, 1, 23000);
    assert.equal(m.irritation, before - 8, 'on the floor it only decays');
  }
  {
    const m = createMood(0);
    moodEvent(m, { type: 'grab' }, 0);
    for (let t = 1000; t <= 61000; t += 1000) moodTick(m, 1, t);
    moodEvent(m, { type: 'release' }, 61000);
    assert.equal(m.transient, null, 'a long hold is not a nap');
    assert.equal(moodOf(m, 61100), 'flying');
  }
  {
    const m = createMood(0);
    moodEvent(m, { type: 'greet' }, 0);
    assert.equal(moodOf(m, 100), 'greeting');
    assert.equal(decayAffection(80, 48 * 3600e3), 40);
    assert.equal(decayAffection(80, -5), 80);
    assert.equal(createMood(0, 500).affection, 100);
  }
}

// ---- lines
{
  const { pickLine, greetingLine, LINES } = R;
  {
    const seq = [0.0, 0.0];
    const rand = () => seq.shift() ?? 0;
    const a = pickLine('purring', 'Pebble', rand);
    const b = pickLine('purring', 'Pebble', rand, a);
    assert.notEqual(a, b, 'no immediate repeat');
    assert.equal(pickLine('purring', null, () => 0.6), 'rock approves', 'name falls back to rock');
    assert.equal(pickLine('purring', '$&', () => 0.6), '$& approves', 'name is not a replacement pattern');
    assert.equal(pickLine('neutral', 'x'), null);
    assert.equal(greetingLine(3 * 86400e3, 'x'), "it's been 3 days. i didn't move.");
    assert.equal(greetingLine(86400e3, 'x'), "it's been a day. i didn't move.");
    assert.ok(LINES.greeting.includes(greetingLine(3600e3, 'x', () => 0)));
  }
}


// ---- name
{
  const { sanitizeName } = R;
  assert.equal(sanitizeName(' Peb\u202Eble\u0000   Rock '), 'Pebble Rock', 'controls and bidi stripped');
  assert.equal(sanitizeName('e\u0301'), 'é', 'NFC');
  assert.equal(sanitizeName('\u{1F937}\u200D\u2640\uFE0F'), '\u{1F937}\u200D\u2640\uFE0F', 'ZWJ emoji kept');
  assert.equal(Array.from(sanitizeName('\u{1FAA8}'.repeat(30))).length, 24, 'emoji count as one');
  assert.equal(sanitizeName('a'.repeat(25)), 'a'.repeat(24));
  assert.equal(sanitizeName('   '), null);
  assert.equal(sanitizeName(42), null);
}

// ---- storage record
{
  const { parseRecord, DEFAULTS } = R;
  for (const bad of ['not json', 'null', '[]', '"x"', '{"v":2,"pets":5}', null]) {
    assert.deepEqual(parseRecord(bad), { ...DEFAULTS }, `defaults for ${bad}`);
  }
  assert.deepEqual(
    parseRecord('{"v":1,"pets":-3,"affection":"x","name":"<b>hi</b>","muted":"yes","firstSeen":1e20,"lastSeen":5}'),
    { ...DEFAULTS, name: '<b>hi</b>', lastSeen: 5 },
    'bad fields fall back, markup kept as text',
  );
  {
    const good = {
      v: 1, name: 'Pebble', seed: 4294967295, pets: 12, lifts: 3, throws: 2, pokes: 5, bumps: 1, naps: 4,
      longestHold: 9000, affection: 55.5, firstSeen: 1, lastSeen: 2, muted: true, namePrompted: true,
    };
    assert.deepEqual(parseRecord(JSON.stringify(good)), good, 'round trip');
    for (const bad of [0, -1, 1.5, 2 ** 32, '7']) {
      assert.equal(parseRecord(JSON.stringify({ v: 1, seed: bad })).seed, 0, `bad seed ${bad}`);
    }
    assert.equal(parseRecord('{"v":1,"lifts":2.5,"naps":-1}').lifts, 0, 'counts are whole and non-negative');
    assert.equal(parseRecord('{"v":1,"affection":400}').affection, 100);
  }
}

// ---- stats
{
  const { statRows, DEFAULTS } = R;
  const rec = { ...DEFAULTS, pets: 1, lifts: 2, bumps: 3, longestHold: 14400, firstSeen: 1000 };
  const rows = Object.fromEntries(statRows(rec, 35, 1000 + 3 * 86400e3));
  assert.equal(rows.together, '3 days');
  assert.equal(rows.fondness, 'fond of you');
  assert.equal(rows.petted, '1 time');
  assert.equal(rows.lifted, '2 times');
  assert.equal(rows['hard landings'], '3');
  assert.equal(rows['longest hold'], '14 s');
  assert.equal(Object.fromEntries(statRows({ ...DEFAULTS }, 0, 5)).together, 'under a day');
  assert.equal(Object.fromEntries(statRows({ ...DEFAULTS, firstSeen: 1 }, 100, 1 + 86400e3)).together, '1 day');
  assert.equal(Object.fromEntries(statRows({ ...DEFAULTS }, 100, 0)).fondness, 'devoted');
  for (const [a, band] of [[0, 'wary'], [14.9, 'wary'], [15, 'warming up'], [29.9, 'warming up'], [30, 'fond of you'],
    [59.9, 'fond of you'], [60, 'devoted']]) assert.equal(Object.fromEntries(statRows(DEFAULTS, a, 0)).fondness, band);
}

// ---- rock drawing
{
  const { rng, rockShape, stoneSVG, rockMarkup, STONES } = R;
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b(), 'rng is deterministic');
  assert.deepEqual(rockShape(123), rockShape(123), 'same seed, same rock');
  assert.notEqual(rockShape(123).d, rockShape(124).d, 'different seed, different rock');

  // even-odd point in polygon
  const inside = (poly, [x, y]) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const kinds = new Set();
  for (let i = 1; i <= 2000; i++) {
    const seed = Math.imul(i, 2654435761) >>> 0 || 1;
    const { kind, outline, eyes, top } = rockShape(seed);
    kinds.add(kind);
    const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
    assert.ok(Math.min(...xs) >= 7.5 && Math.max(...xs) <= 192.5, `seed ${seed} fits the box`);
    assert.ok(Math.abs(Math.max(...ys) - 156) < 0.6 && top >= 23.5, `seed ${seed} rests on the floor`);
    for (const { cx, cy, r, p } of eyes) {
      assert.ok([cx, cy, r, p].every(Number.isFinite), `seed ${seed}: eye placed`);
      assert.ok(p < r && r >= 14 && r <= 22.01, `seed ${seed}: eye sizes`);
      for (let k = 0; k < 24; k++) {
        const ang = k / 24 * 2 * Math.PI;
        const pt = [cx + Math.cos(ang) * (r + 3), cy + Math.sin(ang) * (r + 3)];
        assert.ok(inside(outline, pt), `seed ${seed}: eye sits on the rock`);
      }
    }
    const [l, rr] = eyes;
    assert.ok(Math.hypot(rr.cx - l.cx, rr.cy - l.cy) >= l.r + rr.r + 6, `seed ${seed}: eyes do not overlap`);
  }
  assert.deepEqual([...kinds].sort(), Object.keys(STONES).sort(), 'every stone kind turns up');

  const shape = rockShape(99), m = rockMarkup(shape, 'data:x');
  for (const id of ['pupil-l', 'pupil-r', 'clip-l', 'clip-r', 'stone', 'stone-img']) {
    assert.ok(m.includes(`id="${id}"`), `markup has ${id}`);
  }
  assert.ok(!/\sstyle=|<script|\son\w+=/i.test(m), 'no inline style or handlers (CSP)');
  assert.ok(!/NaN|undefined|Infinity/.test(m), 'all numbers resolved');
  const svg = stoneSVG(shape.kind, 99);
  assert.ok(svg.startsWith('<svg xmlns=') && svg.includes('seed="100"') && !/NaN|undefined/.test(svg));
  assert.equal(stoneSVG('basalt', 4294967295).match(/seed="(\d+)"/)[1], String(4294967295 % 100000 + 1),
    'turbulence seed stays small');
}
