// petrock page wiring: input, render loop, effects, storage; all decisions live in rock.js
import {
  TUNING as T, Strokes, Gesture, createBody, release, stepBody, createPupil, stepPupil, pupilSettled,
  createMood, moodEvent, moodTick, moodOf, decayAffection, MOOD_WORDS, pickLine, greetingLine,
  sanitizeName, parseRecord, DEFAULTS, statRows, STONES, rockShape, rockMarkup, stoneSVG,
} from './rock.js';

const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const stage = $('stage'), rockEl = $('rock'), shadowEl = $('shadow'), bubbleEl = $('bubble'), live = $('live');
const liftBtn = $('act-lift'), soundBtn = $('sound'), form = $('name-form'), input = $('name-input');
const controlsEl = document.querySelector('.controls');
const KEY = 'petrock';
const TRANSIENT = new Set(['startled', 'oof', 'dizzy']);
// sound, haptic, one-shot animation on mood entry
const ENTER = {
  happy: { sound: 'chirp' },
  annoyed: { sound: 'grumble', buzz: [30], flash: 'shake' },
  startled: { sound: 'squeak', buzz: [10], flash: 'jolt' },
  held: { sound: 'pop', buzz: [8] },
  restless: { sound: 'grumble', buzz: [20], flash: 'wiggle' },
  dizzy: { sound: 'warble', buzz: [40, 30, 40] },
  greeting: { sound: 'chirp2', buzz: [10, 40, 10] },
};

const motion = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motion.matches;
motion.addEventListener('change', e => { reduced = e.matches; });

// ---- storage

let rec = load(), skipSave = false, saveTimer = 0;
function load() {
  try { return parseRecord(localStorage.getItem(KEY)); } catch { return { ...DEFAULTS }; }
}
function saveNow() {
  clearTimeout(saveTimer);
  if (skipSave) return;
  rec.affection = Math.round(mood.affection * 10) / 10;
  rec.lastSeen = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch { /* storage blocked: run stateless */ }
}
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1000); }

// ---- per-visitor rock, drawn from stored seed

if (!rec.seed) rec.seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
const seed = rec.seed, shape = rockShape(seed), stone = STONES[shape.kind];
// stone: live svg image, browsers cache raster (measured 60fps at 4x cpu throttle); bake to canvas if real device janks
rockEl.querySelector('svg').innerHTML =
  rockMarkup(shape, `data:image/svg+xml,${encodeURIComponent(stoneSVG(shape.kind, seed))}`);
const pupilEls = [$('pupil-l'), $('pupil-r')];
// eye centres and pupil travel radius (eye r - rim - pupil r), svg units
const EYES = shape.eyes.map(e => ({ cx: e.cx, cy: e.cy, R: e.r - 1 - e.p }));


// ---- layout

let W, H, w, h, s, floorY, bounds, shadowH;
function layout() {
  W = innerWidth; H = innerHeight;
  w = rockEl.offsetWidth; h = rockEl.offsetHeight; s = w / 200;
  // 68% of height, raised to stay 8px above controls, never within one rock height of top
  floorY = Math.max(h, Math.min(H * 0.68, controlsEl.getBoundingClientRect().top - 8));
  shadowH = shadowEl.offsetHeight;
  bounds = { minX: w / 2, maxX: W - w / 2, minY: h / 2, maxY: floorY - h / 2 };
}
layout();

// ---- state

const now0 = performance.now();
const body = createBody(W / 2, bounds.maxY);
const pupils = [createPupil(), createPupil()];
const mood = createMood(now0, decayAffection(rec.affection, rec.lastSeen ? Date.now() - rec.lastSeen : 0));
let gesture = new Gesture(s), hover = new Strokes(s);
let shown = 'neutral', drag = null, grabOff = null, kbHeld = false, liftTo = null, pointer = null;
let prev = { x: body.x, y: body.y, vx: 0, vy: 0 }, tilt = 0, gentleCount = 0;

// ---- loop: runs only while something moves

let raf = 0, last = 0;
function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
function frame(t) {
  raf = 0;
  const dt = Math.min((t - last) / 1000, T.MAX_DT);
  last = t;
  for (const ev of gesture.tick(t)) handle(ev, t);
  if (kbHeld && liftTo) {
    const k = reduced ? 1 : Math.min(1, dt * 10);
    body.x += (liftTo.x - body.x) * k; body.y += (liftTo.y - body.y) * k;
    // raised floor can sit above liftTo
    body.x = clamp(body.x, bounds.minX, bounds.maxX); body.y = clamp(body.y, bounds.minY, bounds.maxY);
  }
  const landing = stepBody(body, dt, bounds, s, reduced);
  if (landing !== null) onLand(landing, t);

  // rock acceleration in svg units drives pupils
  const vx = dt ? (body.x - prev.x) / dt : 0, vy = dt ? (body.y - prev.y) / dt : 0;
  const accel = {
    x: clamp(dt ? (vx - prev.vx) / dt / s : 0, -3e4, 3e4), y: clamp(dt ? (vy - prev.vy) / dt / s : 0, -3e4, 3e4),
  };
  prev = { x: body.x, y: body.y, vx, vy };

  const m = refreshMood(t);
  let settled = true;
  EYES.forEach((eye, i) => {
    const target = eyeTarget(eye, m, t), p = pupils[i];
    stepPupil(p, dt, eye.R, target, accel, reduced);
    pupilEls[i].setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
    if (!pupilSettled(p, target)) settled = false;
  });
  render(vx, dt);

  const busy = body.held || !body.resting || !settled || tilt !== 0 || gesture.mode === 'pending'
    || (mood.transient && t < mood.until) || (m === 'dizzy' && !reduced)
    || (pointer && !pointer.mouse && t < pointer.until); // touch gaze must run out, then recentre
  if (busy) kick();
}

function eyeTarget(eye, m, t) {
  if (m === 'dizzy' && !reduced) {
    const a = t / 1000 * Math.PI * 3;
    return { x: Math.cos(a) * eye.R * 0.8, y: Math.sin(a) * eye.R * 0.8 };
  }
  if (m === 'annoyed') return { x: eye.R * 0.7, y: -eye.R * 0.2 };
  if (m === 'sleepy') return { x: 0, y: eye.R * 0.6 };
  if (m === 'purring') return { x: 0, y: eye.R * 0.3 };
  if (m === 'restless') return { x: 0, y: eye.R * 0.8 };
  if (m === 'startled' || m === 'greeting') return { x: 0, y: 0 };
  if (pointer && body.resting && (pointer.mouse || t < pointer.until)) {
    const ex = body.x + (eye.cx - 100) * s, ey = body.y + (eye.cy - 80) * s;
    const dx = pointer.x - ex, dy = pointer.y - ey, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / (100 * s)) * eye.R * 0.85;
    return { x: dx / d * k, y: dy / d * k };
  }
  return { x: 0, y: 0 };
}

function render(vx = 0, dt = 0) {
  const want = body.resting || reduced ? 0 : clamp(vx / s * 0.012, -15, 15);
  tilt += (want - tilt) * Math.min(1, dt * 12);
  if (Math.abs(tilt) < 0.05) tilt = 0;
  rockEl.style.transform =
    `translate(${body.x - w / 2}px, ${body.y - h / 2}px) rotate(${tilt}deg) scale(${body.held ? 1.05 : 1})`;
  const k = Math.max(0.35, 1 - (bounds.maxY - body.y) / (H * 0.6));
  shadowEl.style.transform = `translate(${body.x - w / 2}px, ${floorY - shadowH / 2}px) scale(${k})`;
  shadowEl.style.opacity = k;
  if (bubbleEl.classList.contains('on')) placeBubble();
}

// ---- mood -> expression and effects

let moodT = 0; // rAF stamps can trail performance.now(): keep mood time monotonic so a crossing fires once
function refreshMood(t) {
  t = moodT = Math.max(t, moodT);
  const m = moodOf(mood, t);
  if (m !== shown) { shown = m; rockEl.dataset.mood = m; label(); onEnter(m, t); kick(); } // new pupil target
  return m;
}
function label() {
  const who = rec.name ? `${rec.name}, a` : 'a';
  rockEl.setAttribute('aria-label', `${who} ${stone.label} with googly eyes, ${MOOD_WORDS[shown]}`);
}

let lastBubble = -1e9, lastLine = null;
function onEnter(m, t) {
  const fx = ENTER[m];
  if (fx) { play(fx.sound); if (fx.buzz) buzz(fx.buzz); if (fx.flash) flash(fx.flash); }
  announce(`${rec.name || 'the rock'} is ${MOOD_WORDS[m]}.`);
  if (m === 'asleep') { rec.naps++; save(); }
  if (m === 'greeting') return; // greet() says its own line
  if (TRANSIENT.has(m) || m === 'restless' || (Math.random() < 0.6 && t - lastBubble >= 4000)) {
    say(pickLine(m, rec.name, Math.random, lastLine), t);
  }
}

function handle(ev, t) {
  switch (ev.type) {
    case 'poke': moodEvent(mood, ev, t); rec.pokes++; save(); break;
    case 'grab':
      moodEvent(mood, ev, t);
      rec.lifts++; save();
      body.held = true; body.resting = false;
      rockEl.classList.add('held');
      if (drag) {
        grabOff = { x: drag.x - body.x, y: drag.y - body.y + 12 * s };
        body.y = clamp(drag.y - grabOff.y, bounds.minY, bounds.maxY);
      }
      break;
    case 'release': {
      rockEl.classList.remove('held');
      const vx = reduced ? 0 : ev.vx, vy = reduced ? 0 : ev.vy;
      release(body, vx, vy);
      // toss from rest: no hold
      if (mood.held) rec.longestHold = Math.max(rec.longestHold, Math.round(t - mood.heldSince));
      moodEvent(mood, ev, t);
      const speed = Math.hypot(vx, vy) / s;
      if (speed > 800) { play('whoosh', Math.min(1, speed / T.THROW_MAX)); rec.throws++; }
      save();
      break;
    }
    case 'stroke': {
      const kind = moodEvent(mood, ev, t);
      rec.pets++; save();
      if (kind === 'gentle') {
        gentleCount++;
        if (gentleCount >= 5 && !rec.name && !rec.namePrompted && form.hidden) openName(false);
        const m = moodOf(mood, t);
        if (m === 'purring') { play('purr'); buzz([6, 60]); } else if (m !== 'startled') pleased();
      }
      break;
    }
  }
  refreshMood(t);
  kick();
}

function onLand(speed, t) {
  const kind = moodEvent(mood, { type: 'land', speed }, t);
  play('thud', Math.min(1, speed / T.LAND_HARD));
  if (kind !== 'soft') { flash('jolt'); rec.bumps++; save(); }
  if (kind === 'oof') buzz([25]);
  refreshMood(t);
}

function greet(msAway, t) {
  moodEvent(mood, { type: 'greet' }, t);
  refreshMood(t);
  say(greetingLine(msAway, rec.name), t);
  kick();
}

// ---- bubble, live region, one-shot animations

let bubbleTimer = 0, bubbleSize = [0, 0];
function say(text, t = performance.now()) {
  if (!text) return;
  lastBubble = t; lastLine = text;
  bubbleEl.textContent = text;
  bubbleSize = [bubbleEl.offsetWidth, bubbleEl.offsetHeight];
  bubbleEl.classList.add('on');
  placeBubble();
  announce(text);
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubbleEl.classList.remove('on'), 2500);
}
function placeBubble() {
  const [bw, bh] = bubbleSize;
  const x = clamp(body.x - bw / 2, 8, Math.max(8, W - bw - 8));
  const y = Math.max(8, body.y - h / 2 + shape.top * s - bh - 14);
  bubbleEl.style.transform = `translate(${x}px, ${y}px)`;
}

let annAt = 0, annLast = '', annNext = '', annTimer = 0;
function announce(text) { // queue joins messages so same-tick mood and bubble both reach the live region
  if (annNext ? annNext.endsWith(text) : text === annLast) return;
  annNext = annNext ? `${annNext.replace(/[^.!?]$/, '$&.')} ${text}` : text; // "hey" + mood: "hey. the rock is..."
  clearTimeout(annTimer);
  annTimer = setTimeout(() => { live.textContent = annLast = annNext; annNext = ''; annAt = performance.now(); },
    Math.max(0, annAt + 2000 - performance.now()));
}

function flash(cls) {
  if (reduced) return;
  rockEl.classList.remove(cls);
  void rockEl.offsetWidth; // restart the animation
  rockEl.classList.add(cls);
  setTimeout(() => rockEl.classList.remove(cls), 400);
}

// eyes squint while gentle strokes keep coming: lid change, so it shows under reduced motion too
let pleasedTimer = 0;
function pleased() {
  if (!rockEl.classList.contains('pleased')) announce(`${rec.name || 'the rock'} likes that.`);
  rockEl.classList.add('pleased');
  clearTimeout(pleasedTimer);
  pleasedTimer = setTimeout(() => rockEl.classList.remove('pleased'), 1500); // matches purring's wait for next stroke
}

function blinkLater() {
  const slow = shown === 'sleepy' || shown === 'content' ? 1.5 : 1;
  setTimeout(() => {
    if (!document.hidden && ['neutral', 'content', 'happy', 'sleepy'].includes(shown)) {
      rockEl.classList.add('blink');
      setTimeout(() => rockEl.classList.remove('blink'), 180);
    }
    blinkLater();
  }, (2000 + Math.random() * 4000) * slow);
}

// ---- sound: synthesised, no files

let ac = null, out = null, noiseBuf = null;
const lastPlay = {};
function audio() {
  if (rec.muted) return null;
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    // context created before any user gesture only logs an autoplay warning
    if (!AC || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return null;
    ac = new AC();
    out = ac.createGain(); out.gain.value = 0.15; out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function envelope(g, t, vol, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.001), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function tone(f, dur, { to = f, type = 'sine', vol = 1, delay = 0 } = {}) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  envelope(g, t, vol, dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(dur, { freq = 800, q = 1, vol = 1, am = 0 } = {}) {
  const a = audio(); if (!a) return;
  const t = a.currentTime, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  envelope(g, t, vol, dur);
  src.connect(f).connect(g);
  if (am) { // tremolo: LFO swings a gain between 0 and 1
    const trem = a.createGain(), lfo = a.createOscillator(), depth = a.createGain();
    trem.gain.value = 0.5; depth.gain.value = 0.5; lfo.frequency.value = am;
    lfo.connect(depth).connect(trem.gain);
    g.connect(trem).connect(out);
    lfo.start(t); lfo.stop(t + dur + 0.05);
  } else g.connect(out);
  src.start(t); src.stop(t + dur + 0.05);
}
const SOUNDS = {
  pop: () => tone(500, 0.08, { to: 900 }),
  squeak: () => tone(900, 0.12, { to: 1500, type: 'triangle' }),
  chirp: () => tone(1200, 0.09, { to: 1700 }),
  chirp2: () => { tone(900, 0.08, { to: 1200 }); tone(1300, 0.1, { to: 1800, delay: 0.1 }); },
  grumble: () => tone(120, 0.35, { to: 80, type: 'sawtooth', vol: 0.35 }),
  thud: k => { tone(110, 0.18, { to: 45, vol: 0.3 + 0.7 * k }); hiss(0.08, { freq: 300, vol: 0.5 * k }); },
  whoosh: k => hiss(0.3, { freq: 500 + 900 * k, q: 0.7, vol: 0.5 * k }),
  warble: () => {
    for (let i = 0; i < 4; i++) tone(760 - i * 120, 0.12, { to: 640 - i * 120, type: 'triangle', delay: i * 0.12 });
  },
  snore: () => hiss(0.9, { freq: 220, q: 2, vol: 0.35, am: 18 }),
  purr: () => hiss(0.45, { freq: 170, q: 1.4, vol: 0.7, am: 25 }),
};
function play(name, k = 1) {
  const t = performance.now();
  if (!SOUNDS[name] || t - (lastPlay[name] || 0) < (name === 'purr' ? 350 : 120)) return;
  lastPlay[name] = t;
  SOUNDS[name](k);
}

let lastBuzz = 0;
function buzz(pattern) {
  const t = performance.now();
  if (rec.muted || !('vibrate' in navigator) || t - lastBuzz < 150) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // blocked before any gesture
  lastBuzz = t;
  navigator.vibrate(pattern);
}

// ---- pointer input

rockEl.addEventListener('pointerdown', e => {
  if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault();
  rockEl.setPointerCapture(e.pointerId);
  const t = performance.now();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  gesture.down(e.clientX, e.clientY, t);
  if (kbHeld) { // keyboard-lifted rock grabbed by pointer: hand over to drag
    kbHeld = false; liftTo = null; liftBtn.textContent = 'lift';
    gesture.mode = 'lift';
    grabOff = { x: drag.x - body.x, y: drag.y - body.y };
  }
  kick();
});
rockEl.addEventListener('pointermove', e => {
  const t = performance.now();
  if (drag && e.pointerId === drag.id) {
    drag.x = e.clientX; drag.y = e.clientY;
    for (const ev of gesture.move(e.clientX, e.clientY, t)) handle(ev, t);
    if (gesture.mode === 'lift' && grabOff) {
      body.x = clamp(drag.x - grabOff.x, bounds.minX, bounds.maxX);
      body.y = clamp(drag.y - grabOff.y, bounds.minY, bounds.maxY);
      kick();
    }
  } else if (!drag && e.pointerType === 'mouse' && e.buttons === 0) {
    const ev = hover.push(e.clientX, t);
    if (ev) handle(ev, t);
  }
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const t = performance.now();
  const evs = cancelled ? gesture.cancel() : gesture.up(e.clientX, e.clientY, t);
  drag = null; grabOff = null;
  for (const ev of evs) handle(ev, t);
  if (e.pointerType !== 'mouse') pointer = { x: e.clientX, y: e.clientY, mouse: false, until: t + 1500 };
}
rockEl.addEventListener('pointerup', e => endDrag(e, false));
rockEl.addEventListener('pointercancel', e => endDrag(e, true));
rockEl.addEventListener('lostpointercapture', e => endDrag(e, true));
rockEl.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hover.reset(); });
rockEl.addEventListener('contextmenu', e => e.preventDefault());

addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  pointer = { x: e.clientX, y: e.clientY, mouse: true };
  if (body.resting) kick();
}, { passive: true });
let panelAtDown = false; // popover light dismiss closes panel before click lands
stage.addEventListener('pointerdown', e => {
  panelAtDown = !!document.querySelector('.panel:popover-open');
  if (rockEl.contains(e.target)) return;
  const t = performance.now();
  if (e.pointerType !== 'mouse') { pointer = { x: e.clientX, y: e.clientY, mouse: false, until: t + 1500 }; kick(); }
});
stage.addEventListener('click', e => { // click-to-place (WCAG G219) on click, so sliding off cancels (SC 2.5.2)
  if (!kbHeld || panelAtDown || rockEl.contains(e.target)) return;
  body.x = clamp(e.clientX, bounds.minX, bounds.maxX); drop();
});
// first gesture anywhere unlocks audio
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => audio(), { capture: true, once: true });

// ---- buttons and keys: non-drag path

$('act-pet').addEventListener('click', () => {
  flash('wiggle'); handle({ type: 'stroke', speed: 300 }, performance.now());
});
liftBtn.addEventListener('click', () => (kbHeld ? drop() : liftUp()));
$('act-toss').addEventListener('click', toss);
$('act-poke').addEventListener('click', () => handle({ type: 'poke' }, performance.now()));

function liftUp() {
  if (body.held || drag) return;
  handle({ type: 'grab' }, performance.now());
  kbHeld = true;
  liftTo = { x: body.x, y: Math.max(bounds.minY, Math.min(H * 0.4, bounds.maxY - h / 2)) }; // rise above raised floor
  liftBtn.textContent = 'drop';
}
function drop() {
  if (!kbHeld) return;
  kbHeld = false; liftTo = null; liftBtn.textContent = 'lift';
  handle({ type: 'release', vx: 0, vy: 0 }, performance.now());
}
function toss() {
  if (drag) return;
  if (kbHeld) { kbHeld = false; liftTo = null; liftBtn.textContent = 'lift'; }
  if (reduced) body.y = Math.max(bounds.minY, Math.min(body.y, H * 0.4)); // no throw: lift and fall straight
  const dir = Math.random() < 0.5 ? -1 : 1;
  handle({ type: 'release', vx: dir * (500 + Math.random() * 700) * s, vy: -(1100 + Math.random() * 500) * s },
    performance.now());
}
addEventListener('keydown', e => {
  if (!kbHeld || e.target === input || document.querySelector('.panel:popover-open')) return; // keys belong to those
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    liftTo.x = clamp(liftTo.x + (e.key === 'ArrowLeft' ? -1 : 1) * W * 0.05, bounds.minX, bounds.maxX);
    kick();
  } else if (e.key === 'Escape') drop();
});

// ---- naming, footer

function openName(focus) {
  input.value = rec.name || '';
  form.hidden = false;
  if (focus) input.focus(); // not on auto prompt: no keyboard popping up mid-stroke
  else announce(form.querySelector('label').textContent);
}
form.addEventListener('submit', e => {
  e.preventDefault();
  const name = sanitizeName(input.value);
  if (form.contains(document.activeElement)) $('rename').focus(); // hiding the form would drop focus to body
  form.hidden = true; rec.namePrompted = true;
  if (name) { rec.name = name; applyName(); say(`${name}. i like it.`); }
  saveNow();
});
$('name-skip').addEventListener('click', () => {
  if (form.contains(document.activeElement)) $('rename').focus();
  form.hidden = true; rec.namePrompted = true; saveNow();
});
$('rename').addEventListener('click', () => openName(true));
function applyName() { document.title = rec.name ? `${rec.name} · petrock` : 'petrock'; label(); }

// labelled with what a click does
function soundLabel() { soundBtn.textContent = rec.muted ? 'sound on' : 'sound off'; }
soundBtn.addEventListener('click', () => { rec.muted = !rec.muted; soundLabel(); saveNow(); play('chirp'); });

$('forget').addEventListener('click', () => {
  if (!confirm(`forget ${rec.name || 'your rock'}? a different rock will take its place. this can't be undone.`)) {
    return;
  }
  skipSave = true;
  try { localStorage.removeItem(KEY); } catch { /* nothing to forget */ }
  location.reload();
});

// stats and info are native popovers: open, close, Esc and outside clicks need no code
$('stats').addEventListener('beforetoggle', e => {
  if (e.newState !== 'open') return;
  $('stats-title').textContent = rec.name ? `${rec.name}, ${stone.label}` : `your ${stone.label}`;
  $('stats-list').replaceChildren(...statRows(rec, mood.affection, Date.now()).flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    return [dt, dd];
  }));
});

// ---- lifecycle

let hiddenAt = 0, snores = 0;
setInterval(() => { // 1 Hz: irritation, idle moods, snoring, nagging to be put down
  if (document.hidden) return;
  const t = performance.now();
  moodTick(mood, 1, t);
  const m = refreshMood(t);
  if (m === 'asleep' && ++snores % 4 === 0) {
    play('snore');
    if (snores % 12 === 0) say(pickLine('asleep', rec.name, Math.random, lastLine), t);
  }
  if (m === 'restless' && t - lastBubble >= 5000) {
    say(pickLine('restless', rec.name, Math.random, lastLine), t);
    play('grumble'); buzz([20]); flash('wiggle');
  }
}, 1000);
document.addEventListener('visibilitychange', () => {
  const t = performance.now();
  if (document.hidden) { hiddenAt = t; saveNow(); return; }
  if (hiddenAt) moodTick(mood, (t - hiddenAt) / 1000, t); // irritation decays while hidden
  if (hiddenAt && t - hiddenAt >= 5 * 60e3) greet(t - hiddenAt, t);
  kick();
});
addEventListener('pagehide', saveNow);
addEventListener('storage', e => { // another tab saved or forgot: adopt it so this tab never writes stale data back
  if (e.key !== KEY && e.key !== null) return;
  rec = load();
  if (rec.seed !== seed) { skipSave = true; location.reload(); return; } // forgotten or replaced: a different rock
  mood.affection = rec.affection; applyName(); soundLabel();
});
function relayout() {
  layout();
  if (liftTo) liftTo.y = Math.max(bounds.minY, Math.min(liftTo.y, bounds.maxY - h / 2));
  if (body.resting) body.y = bounds.maxY;
  body.x = clamp(body.x, bounds.minX, bounds.maxX);
  body.y = clamp(body.y, bounds.minY, bounds.maxY);
  render();
  kick();
}
addEventListener('resize', () => {
  relayout();
  if (gesture.mode === 'idle') gesture = new Gesture(s);
  hover = new Strokes(s);
});
new ResizeObserver(relayout).observe(controlsEl); // name form and text size move the floor

if (!rec.firstSeen) rec.firstSeen = Date.now();
const away = rec.lastSeen ? Date.now() - rec.lastSeen : 0;
for (const el of document.querySelectorAll('[data-js]')) el.hidden = false;
applyName(); soundLabel(); render();
if (away >= 3600e3) greet(away, now0);
saveNow();
blinkLater();
kick();
