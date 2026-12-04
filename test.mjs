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

