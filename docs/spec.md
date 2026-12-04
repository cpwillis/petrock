# petrock: spec

A white screen with one rock with googly eyes. You can pet it, pick it up, throw it and name it. It has feelings about
all of that and shows them. Every visitor gets their own rock, generated from a seed kept in their browser. Live at
`https://petrock.cpwillis.dev`, served as Cloudflare Workers static assets from the public repo `cpwillis/petrock`.

## 1. Goals and non-goals

Goals

- One-gimmick web toy that is charming within 5 seconds and still rewarding at 5 minutes.
- Three distinct verbs with distinct reactions: pet (stroke), lift (drag and throw), poke (tap).
- Emotional feedback through eyelids, gaze, speech bubbles, synth sounds and haptics.
- Looks like a real stone with stick-on googly eyes, not a cartoon. No two visitors get the same rock.
- Remembers its seed, name, what you have done to it, and when you were last here (this device only).
- Same house style as `skribbl` and `website`: plain HTML/CSS/JS, no build step, no dependencies, one
  `node test.mjs` self-check, `wrangler.jsonc` with a `custom_domain` route.
- Public-repo hygiene: full GitHub community profile, CI, pinned actions, strict CSP, WCAG 2.2 AA.

Non-goals (add when there is a reason)

- Accounts, sync across devices, leaderboards, any backend or Worker script.
- Care-sim mechanics (hunger, needs meters, death). Prior art shows they turn a toy into a chore. The stats panel
  is a record of what happened, never a chore.
- PWA, service worker, offline. Nothing to cache beyond what HTTP already does.
- Dark mode. The brief is a white screen. `color-scheme: light` is pinned.
- Multiple rocks per visitor, choosing or rerolling a rock (forget is the only way to a new one), accessories, i18n.
- iOS haptics via the hidden `<input type=checkbox switch>` hack. Undocumented, has already broken once.

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Feedback channels | Eyelids and gaze (no brows or cheeks: they read as cartoon on a real stone), speech bubbles, Web Audio synth sounds, `navigator.vibrate` haptics |
| Rock look | Generated per visitor from a stored seed: lumpy outline, one of four stone kinds, realistic stick-on googly eyes |
| Memory | Seed, name, interaction counts, affection, first/last seen, mute flag. `localStorage` only |
| Drop behaviour | Gravity, wall/floor bounce, throw on release; landing speed drives the reaction |
| Analytics | Cloudflare Web Analytics (cookieless); the edge injects the beacon, no token in the repo |
| Hosting | Workers static assets, not legacy Pages (Cloudflare's current path for new static sites) |
| Tooling | `wrangler@4` + `wrangler.jsonc`. The new `cf` CLI is still beta, so not adopted |
| Policies | `info` panel links to shared `https://cpwillis.dev/terms` and `/privacy` (new tab); no per-site policy pages |
| Action row | `poke` `pet` `lift` `toss` always visible, quiet styling; doubles as onboarding |
| Sound default | On, low volume, starts on first touch; footer toggle mutes sound and haptics, labelled with its action |
| Footer | `rename` `sound off` `stats` `info`; counts, forget, links and the affiliation line live in the panels |
| Long hold | Held over `HELD_LONG_MS` it asks to be put down and gets irritated |

## 3. Prior art and what we take from it

| Project | What it does | Lesson |
|---|---|---|
| [Virtual Pet Rock](https://drewcaines.itch.io/virtual-pet-rock) (itch.io, Unity) | Feed and play buttons, deadpan rock | Keep the deadpan voice, but always react visibly |
| [A Pet Rock?!](https://basklein.itch.io/a-pet-rock) (HTML5 jam) | Mouse/touch toy | The verbs must be discoverable without a tutorial |
| [My Digital Rock Pet](https://aplaxco.itch.io/my-digital-rock-pet), [Pet Rock (iOS)](https://apps.apple.com/us/app/id1628218005), [iPetRock](https://apps.apple.com/us/app/ipetrock/id302865248) | Tamagotchi-style care sims | Stats and upkeep are a different product. Out of scope |
| [My Pet Rock](https://presidentfoxman.itch.io/my-pet-rock) (Godot) | Desktop pet rock | Eyes are the main emotional channel |
| [Brush Nooli](https://www.producthunt.com/p/brush-nooli), cat-petting browser toys | Stroke to make it purr | Reward slow, sustained strokes; punish mashing; idle returns to neutral |
| [MIT Eye Roller](https://www.media.mit.edu/projects/eye-roller/overview/), [Teague Labs googly eyes](https://medium.com/teague-labs/googley-eyes-for-vr-masks-5a1aa6ed422b) | Pupil as a body inside a circle, spring to centre, gravity plus motion | A damped spring in a clamped circle is the whole trick. About 20 lines, no physics library |

Gap this fills: no pet-rock toy found that combines stroke, drag/throw and visible emotion on one page.

Constraints the research surfaced

- `navigator.vibrate` is not implemented in WebKit (iOS/macOS)
  ([W3C report](https://w3c.github.io/vibration/reports/implementation.html),
  [caniuse](https://caniuse.com/mdn-api_navigator_vibrate)). Haptics are an Android/Chromium bonus;
  every haptic has a visual twin.
- Audio needs a user gesture before an `AudioContext` will run. The first touch of the rock is that gesture.
- WCAG 2.2 SC 2.5.7 Dragging Movements requires a single-pointer, non-drag alternative to drag
  ([Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements),
  [G219](https://www.w3.org/WAI/WCAG22/Techniques/general/G219)). A keyboard route alone does not satisfy it.

## 4. Name

`petrock` is unrelated to the Pet Rock brand. Naming rules:

- Product name is always lowercase one word `petrock`. Never "Pet Rock", never with ®/™.
- `<title>`, meta description, OG tags and README describe it as "a rock with googly eyes", not as a pet rock product.
- README, `info` panel and 404 page carry "Not affiliated with or endorsed by the owner of the PET ROCK trademark."
- All art and copy original. No reference to the 1975 box, carrying case or owner's manual.
- No monetisation of any kind.

## 5. Experience

### 5.1 Scene

- Full-viewport stage, `#fff`, `100dvh` (fallback `100vh`), no scroll; first-paint text only in action row and footer.
- Invisible floor at 68% of stage height, raised when needed to stay 8px above the top of the controls (short or
  landscape viewports, name form open, large text), but never closer than one rock height to the top. Soft grey
  ellipse shadow under the rock; shrinks and fades as the rock rises.
- Rock width `clamp(140px, 34vmin, 300px)`, centred horizontally, resting on the floor.
- Below the floor: action row (`poke` `pet` `lift` `toss`), then footer. Both lowercase, quiet, text-only, AA contrast
  (`#5f5f5f` on white, 6.4:1).
- Footer: `rename` `sound off` `stats` `info` (5.12).
- `<noscript>`: "This rock needs JavaScript to have feelings." The rock is drawn by JS from the visitor's seed, so
  there is no rock without JS.

### 5.2 The rock

- One rock per visitor. On first visit `app.js` draws a random 32-bit seed (`crypto.getRandomValues`, never 0) and
  stores it in the record (5.8). The same seed always gives the same rock. `forget` is the only way to a new one.
- `rockShape(seed)` in `rock.js` (pure, tested) derives:
  - Kind: one of `granite`, `basalt`, `sandstone`, `pebble` (`STONES`: colours, noise and speck settings, label).
  - Outline: 13 points on a lumpy ellipse (three low harmonics with seeded phases and amplitudes, seeded aspect),
    underside squashed flat, smoothed as a closed Catmull-Rom curve, fitted centred in the 200x160 viewBox at most
    184 wide and 132 tall, resting on y=156.
  - Eyes: two stick-on googly eyes, radius 14 to 22 and slightly mismatched, pupil half the eye radius. Placed just
    under the top edge at a shared height, and only where the eye plus its contact shadow lies wholly on the stone
    (point in polygon against the sampled outline); narrow or steep stones pull the eyes together, then shrink them.
- `stoneSVG(kind, seed)` is a standalone surface SVG: gradient, `feTurbulence` fractal noise lit by `feDiffuseLighting`,
  and one to three thresholded noise layers as mineral specks. Turbulence seeds are `seed % 100000 + 1` plus a small
  per-layer offset: raw 32-bit seeds lose precision past 2^24 and clamp near 2^31, so many visitors would share noise.
- `rockMarkup(shape, href)` is the inner markup of the rock SVG. The stone SVG goes in once as a `data:` image inside
  a `userSpaceOnUse` pattern that fills the body and both eyelids, so the lids are made of the same stone. A radial
  shade gives volume. Googly eyes: contact shadow, paper-white disc with a soft edge, pupil with its own shadow, thin
  rim, clear-dome highlight arc and glint. Gradients only, no runtime filters.
- `app.js` sets the markup with `innerHTML` (constants and numbers only, no stored strings) before anything else
  touches the rock. The stone image stays a live SVG image: browsers cache its raster, measured 60 fps at 4x CPU
  throttle. Bake it to a canvas bitmap only if a real device janks.
- Expression parts, toggled by `data-mood` on the root plus CSS transitions:
  - Upper lids: stone rects clipped to each eye with a dark edge, `transform-box: fill-box`, sliding down
    `2r * --lid`. Closed = upper lid edge meets the raised lower lid just below centre (asleep, oof, blink).
  - Lower lids: stone circles that rise `r * --squint` for the happy squint.
- No mouth, brows or cheeks. Emotion lives in lids, gaze, bubbles and body motion.
- Only painted parts take pointer input (`pointer-events` on SVG children), so empty box corners do not grab the rock.
- CSP has `style-src 'self'`, so no `style=""` attributes in the SVG. Presentation attributes and classes only.
- `404.html` and `favicon.svg` use the fixed showcase seed `4203543429` (granite), generated from the same functions.

### 5.3 Verbs and gesture rules

All input is Pointer Events with `setPointerCapture`, one codepath for mouse, pen and touch. `touch-action: none`
on the rock only, so the rest of the page still pinch-zooms.

| Verb | Input | Rule |
|---|---|---|
| Poke | Press on rock, release | Release within `TAP_MS` and moved less than `TAP_PX` |
| Lift | Press on rock, then drag or hold | Travel over `LIFT_PX` in any direction that is not mostly sideways, or held still for `HOLD_MS` |
| Pet (touch/pen, or mouse with button) | Press on rock, rub sideways | Horizontal travel over `PET_PX` with `abs(dx) > PET_RATIO * abs(dy)` first, or a full stroke before that. Rock stays on the floor |
| Pet (mouse hover) | Rub over rock, no button | Counted the same way, from hover `pointermove` while over the rock |
| Drop / throw | Release while lifted | Velocity from the last `THROW_WINDOW_MS` of samples, capped at `THROW_MAX` |

Held still means no `TAP_PX` of travel from where the press last settled. A press that rubs (a mostly sideways leg of
`TAP_PX` or more that doubles back by `TAP_PX`) is never held still: it lifts only by dragging, and a quick release near
where it started is still a poke. Pushing a sideways leg further holds the hold clock back by at most `HOLD_MS`, so the
slow turn of a small rub shows before the press would lift.

A stroke is a run of horizontal movement between two direction reversals (a reversal needs `REVERSE_PX` of backtrack, so
jitter is ignored), at least `STROKE_MIN_PX` long. Speed is length over duration. Gentle: under `STROKE_FAST`. Fast
strokes, or over `MASH_RATE` strokes per second, count as mashing.

While lifted: rock scales to 1.05, tilts up to ±15° from horizontal velocity, lids open fully, pupils swing against
acceleration. Held over `HELD_LONG_MS` it turns `restless` (5.5). On release it falls under gravity, bounces off walls,
ceiling and floor with restitution, slides with floor friction, settles. Tilt eases back to 0 on landing. No full spins.

Landing reaction by vertical impact speed: under `LAND_SOFT` content, up to `LAND_HARD` "oof" (jolt, eyes squeezed
shut), above `LAND_HARD` dizzy (pupils orbit for 2.5 s, half lids). Stone does not squash; landings jolt instead.

Non-drag alternatives (WCAG 2.5.7 and keyboard), in the action row:

- `poke`: the same as a tap on the rock.
- `pet`: one gentle stroke animation and its reaction per activation.
- `lift`: rock rises to 40% height, or half its height above a raised floor, in the held state; label becomes
  `drop`. While held this way, clicking or tapping anywhere on the stage drops it at that x (G219 click-to-place);
  arrow keys move it by 5% of stage width; `drop` or Escape lets it fall.
- `toss`: throws the rock in a random up-and-sideways direction at medium speed.

### 5.4 Pupils

Each pupil is a 2D offset `p` inside radius `R = eyeR - 1 - pupilR` (1 unit of rim):

```
a = -K * (p - target) - C * v - bodyAccel + GRAVITY_EYE * down
v += a * dt;  p += v * dt
if |p| > R: p = R * p/|p|; reflect radial component of v with restitution EYE_BOUNCE
```

- `bodyAccel` is the rock's acceleration this frame, so pupils lag and slosh when it is dragged or lands.
- `target`: centre by default; when the rock is resting and a mouse hovers the stage, a point toward the cursor
  (eyes follow you). On touch, toward the last touch point for 1.5 s.
- Dizzy overrides `target` with a circular orbit. Restless looks down at the floor.

### 5.5 Mood model

Two scalars plus timers, all in a pure module.

- `affection` 0..100, persisted. On load it decays with elapsed time: `a *= 0.5 ** (hoursAway / 48)`.
- `irritation` 0..100, session only, decays `IRRITATION_DECAY` per second.
- `idleFor`: seconds since the last interaction.
- `transient`: a short override with an expiry (`startled`, `oof`, `dizzy`, `greeting`).
- `heldSince`: when the current lift started.

| Event | Effect |
|---|---|
| Gentle stroke | `affection += 4`, `irritation -= 2`, pets += 1 |
| Fast stroke or mashing | `irritation += 12`, `affection += 0.5`, pets += 1 |
| Poke | `irritation += 6`, transient `startled` 0.6 s. Three pokes in 2 s: `irritation += 20` |
| Soft landing | `affection += 1` |
| Oof landing | `irritation += 10`, transient `oof` 1 s |
| Dizzy landing | `irritation += 25`, transient `dizzy` 2.5 s |
| Any interaction while asleep | transient `startled`, then `sleepy` for 3 s |
| Held longer than `HELD_LONG_MS` | `irritation += HELD_IRRITATION` per second (net +3/s after decay), so a long hold leaves it annoyed |
| Load after 1 h or more away, or tab visible after 5 min or more hidden | transient `greeting` 2.5 s |

Displayed mood, first match wins:

1. `transient` if not expired
2. `restless` while lifted for `HELD_LONG_MS` or more, `held` while lifted, `flying` while airborne after a throw
3. `asleep` if `idleFor >= 60`, `sleepy` if `idleFor >= 25`
4. `annoyed` if `irritation >= 50`
5. `purring` if a gentle stroke happened in the last 1.5 s and `affection >= 40`
6. `happy` if `affection >= 60`
7. `content` if `affection >= 30`
8. `neutral`

Expression table:

| Mood | Lids | Pupils | Sound | Haptic |
|---|---|---|---|---|
| neutral | open, random blink every 2 to 6 s | physics | none | none |
| content | slightly lowered, slower blinks | physics | none | none |
| happy | happy squint | physics | soft chirp on entry | none |
| purring | happy squint, deeper | settle down-centre | purr loop while stroking | `[6, 60]` pulses while stroking |
| annoyed | half | glance away | low grumble on entry | `[30]` |
| startled | wide, jolt | snap to centre | squeak | `[10]` |
| held | wide | physics, sloshy | pop on pickup | `[8]` |
| restless | lowered, slight squint, wiggle | look down at the floor | grumble on entry and with each nag | `[20]` |
| flying | wide | physics | whoosh scaled by speed | none |
| oof | squeezed shut briefly, jolt | physics | thud | `[25]` |
| dizzy | half | orbit | descending warble | `[40, 30, 40]` |
| sleepy | heavy, slow blinks | drift down | none | none |
| asleep | closed | hidden | soft snore every 4 s | none |
| greeting | squint | toward centre | two-note chirp | `[10, 40, 10]` |

Every haptic has a visual twin (shake, jolt, wiggle or blink), so iOS loses nothing important.

Gentle strokes squint the eyes while they keep coming (until 1.5 s after the last) unless the mood has its own squint or
is `startled`. A lid change, not motion, so it shows under reduced motion and on the `pet` button too.

### 5.6 Speech bubbles

- One bubble at a time, above the rock, follows it, 2.5 s, fades. Lowercase, deadpan, short.
- Shown on mood entry with probability 0.6, and at most one every 4 s, except transients and `restless`, which
  always show. While restless it nags again about every 5 s, with a wiggle and a grumble.
- Lines picked at random from a per-mood pool without immediate repeats. `{name}` substitutes the name or "rock".
- Example pool (final copy written at build time, original only):
  - content: "this is fine." / "rock solid."
  - purring: "prrr" / "more of that" / "{name} approves"
  - annoyed: "gently." / "i am a rock, not a drum"
  - startled: "!" / "hey"
  - held: "whoa" / "i can see my spot from here"
  - restless: "hey. put me down." / "i would like the ground back."
  - dizzy: "which way is down" / "i saw bedrock"
  - asleep: "zz" / "zzz"
  - greeting: "you came back." / "it's been 3 days. i didn't move."
- Rendered with `textContent` only. The same text goes to the live region (5.10).

### 5.7 Naming

- First visit: after the 5th gentle stroke, a small inline form appears above the action row:
  "it seems to like you. name it?" `[input] [save] [not now]`. Not a modal, does not block the rock.
- `not now` stops automatic prompting for good. `rename` in the footer opens it any time.
- Input: `maxlength=24`, `autocomplete=off`, `enterkeyhint=done`, `spellcheck=false`, visible `<label>`.
- Sanitise: NFC normalise, strip `\p{C}` except ZWJ/ZWNJ (control and format characters, including bidi
  overrides), collapse whitespace, trim, keep the first 24 code points. Empty means no name.
- On save: greeting bubble "{name}. i like it.", `document.title` becomes `{name} · petrock`, rock `aria-label`
  uses the name, and the stats panel title becomes `{name}, {stone label}`.
- The name never leaves the device and is never put in a URL.

### 5.8 Memory

One `localStorage` key, `petrock`, JSON:

```json
{ "v": 1, "name": null, "seed": 0, "pets": 0, "lifts": 0, "throws": 0, "pokes": 0, "bumps": 0, "naps": 0,
  "longestHold": 0, "affection": 0, "firstSeen": 0, "lastSeen": 0, "muted": false, "namePrompted": false }
```

- `seed`: integer 1 to 2^32-1; 0 = unset (new one drawn and saved). Pre-seed records stay `v: 1`, seeded on next load.
- Counts (whole, non-negative): `pets` strokes, `lifts` grabs and lift-button lifts, `throws` releases faster than
  800 px/s per 200 px of rock, `pokes`, `bumps` oof/dizzy landings, `naps` entries into `asleep`; `longestHold` in ms.

- Every field is validated on read (type, range, finite numbers); a bad field falls back to its default, an unknown
  `v` resets the whole record. A corrupt value never throws.
- All access wrapped in `try/catch`. If storage is unavailable the toy runs stateless and says nothing about it.
- Writes debounced 1 s, plus a flush on `visibilitychange` to hidden and on `pagehide`.
- Another tab's write (`storage` event) replaces this tab's record and affection, so an older tab never overwrites
  newer data or undoes `forget`. If that record holds a different seed (forgotten or replaced), this tab reloads without
  saving, so it shows the same rock.
- `forget this rock` in the stats panel: native `confirm("forget {name}? a different rock will take its place. this
  can't be undone.")`, then removes the key and reloads, which draws a new seed.

### 5.9 Sound, haptics, motion

- Sound: one `AudioContext`, created on the first pointerdown or button press. Every sound is synthesised
  (oscillators, filtered noise, gain envelopes); no audio files. Master gain low (0.15). Purr is filtered noise
  amplitude-modulated at about 25 Hz. Footer toggle persisted as `muted`, labelled with what a click does: `sound off`
  while sound plays, `sound on` while muted. It also mutes haptics.
- Haptics: `if ('vibrate' in navigator)` only. Patterns from the expression table. Never more than one call per 150 ms.
- `prefers-reduced-motion: reduce`: no throw (release drops straight down, short ease, no bounce), no jolt, shake
  or wiggle, pupils heavily damped with no orbit (dizzy shown by lids and bubble), bubble fade only. Evaluated live via
  `matchMedia(...).addEventListener('change', ...)`.

### 5.10 Accessibility

- Rock: `role="img"`, `aria-label="{name, }a {stone label} with googly eyes, {mood}"` (eg "a granite rock with
  googly eyes, calm"), updated on mood change. Not a tab stop; the action row is the interactive path.
- Action row, footer and panels are real `<button>`s and `<a>`s with visible `:focus-visible` rings.
- Panels (5.12) are non-modal `role="dialog"` popovers labelled by their heading; opening focuses `close`
  (`autofocus`), Esc and outside clicks close, focus returns to the opener. Links that open a new tab say so to
  screen readers ("(opens in new tab)", G201).
- Visually hidden `<p aria-live="polite" aria-atomic="true">` receives bubble text and mood changes
  ("{name} is purring."), plus "{name} likes that." when a run of gentle strokes starts. Throttled to one per 2 s,
  deduped; messages queued together are joined as sentences.
- Targets at least 24×24 CSS px (SC 2.5.8). No information by colour alone. Text resizes to 200% without loss.
- Single-pointer non-drag alternatives for every drag (5.3). No time limits. Nothing flashes more than 3 per second.

### 5.11 Lifecycle and edge cases

- Animation loop on `requestAnimationFrame` runs only while something moves (rock not at rest, pupils not settled,
  dizzy orbit). At rest the page is idle; blinks and snores are `setTimeout`s.
- `dt` clamped to 1/30 s so a slow frame or tab switch cannot tunnel the rock through the floor.
- Tab hidden: loop stops, time recorded. Visible again: idle timers advance by the gap, greeting if 5 min or more.
- Resize, orientation change and controls resize (name form, text size): recompute floor and walls, clamp
  the rock inside, snap to floor if resting.
- `pointercancel` and `lostpointercapture` behave like release with zero velocity.
- Multi-touch: only the first pointer on the rock counts until it is released.
- Context menu and text selection suppressed on the rock only (`user-select: none`, `contextmenu` prevented).

### 5.12 Stats and info

Two native `popover` panels opened from the footer (`popovertarget`), so open, close, Esc and outside click need no JS.
Centred, white, 2px ink border, faint backdrop. Capped at the viewport height minus 2rem and scrolls inside when taller
(400% zoom, phone landscape), so `forget` and `close` stay reachable.

- `stats` (shown once JS runs): title `your {stone label}` or `{name}, {stone label}`, then rows built on each open by
  `statRows(rec, affection, now)` in `rock.js` (pure, tested): together (`under a day` or `N days`), fondness (`wary`
  under 15, `warming up`, `fond of you` from 30, `devoted` from 60), petted, lifted, thrown, poked, hard landings, naps,
  longest hold. Then `forget this rock` and `close`.
- `info` (works without JS): one-line pitch, "your rock lives only in this browser.", links `source` `terms` `privacy`
  opening in a new tab (`target="_blank" rel="noopener"`, so a click never loses the rock's live state), the affiliation
  line in small muted text, `close`.
- All text set with `textContent`; the name is never parsed as markup.

## 6. Architecture

### 6.1 Approaches considered

| Option | Pros | Cons |
|---|---|---|
| **A. Inline SVG + DOM transforms + hand-rolled physics (chosen)** | Crisp at any size, renders before JS, expressions are CSS classes, tiny, accessible tree, easy to test pure logic | Hand-tune a few constants |
| B. Canvas 2D | Full control, one draw call | Blank until JS runs, no DOM for a11y, more code for text and hit-testing |
| C. Matter.js / Planck.js | Real collisions | 80 KB+ dependency for one body and two springs; breaks no-dependency rule |

### 6.2 Files

```
public/
  index.html             markup, empty rock SVG (app.js draws the visitor's rock), panels, meta, OG, JSON-LD
  404.html               showcase rock (static markup from rock.js), eyes closed, "nothing here. not even a pebble."
  _headers               security headers and CSP
  robots.txt             allow all, sitemap link
  sitemap.xml            one URL
  favicon.svg            showcase rock outline with flat eyes
  apple-touch-icon.png   180x180
  social-card.png        1200x630, made once from the same SVG and committed
  css/style.css
  js/rock.js             pure: gesture classifier, body physics, pupil springs, mood model, name sanitiser,
                         storage record validation, stats rows, seeded rock shape and SVG markup. No DOM, no
                         globals, ES module exports
  js/app.js              DOM wiring: pointer and button events, render loop, bubbles, live region, sound,
                         haptics, storage I/O. Imports rock.js
test.mjs                 node self-check, imports public/js/rock.js directly
wrangler.jsonc
.github/
  workflows/ci.yml
  dependabot.yml
  ISSUE_TEMPLATE/bug_report.md
  ISSUE_TEMPLATE/feature_request.md
  PULL_REQUEST_TEMPLATE.md
.claude/launch.json      npx serve public on :4173, same as skribbl
.editorconfig
.gitattributes           * text=auto eol=lf
.gitignore               house template (DS_Store, .wrangler, .dev.vars*, .env*)
CODE_OF_CONDUCT.md       Contributor Covenant 2.1; reports via GitHub private reporting or profile, no email
CONTRIBUTING.md
LICENSE                  MIT, Copyright (c) 2026 cpwillis
README.md
SECURITY.md
docs/spec.md             this file
```

Two JS files, split on the only boundary that matters: pure logic (testable in Node, no DOM) and side effects. ES
modules, so `test.mjs` imports `rock.js` without the `vm` stubbing skribbl needs.

### 6.3 Data flow

```
pointer / button / key events
        |
        v
gesture classifier (rock.js) --> verb events: stroke{speed}, poke, grab, release{vx,vy}, landing{speed}
        |                                   |
        v                                   v
body physics step (rock.js)        mood.update(event, now) (rock.js)
        |                                   |
        +---------------+-------------------+
                        v
               render (app.js): rock transform, shadow, data-mood, pupil positions
                        |
                        v
       side effects (app.js): bubble, live region, sound, haptic, debounced save
```

### 6.4 Tunables

All in one exported `TUNING` object in `rock.js`, so on-device calibration is one edit. Starting values:

| Name | Value | Name | Value |
|---|---|---|---|
| `TAP_MS` | 250 | `GRAVITY` | 2400 px/s² |
| `TAP_PX` | 8 | `RESTITUTION` | 0.35 |
| `LIFT_PX` | 16 | `FLOOR_FRICTION` | 6 /s |
| `HOLD_MS` | 250 | `THROW_WINDOW_MS` | 80 |
| `PET_PX` | 20 | `THROW_MAX` | 4000 px/s |
| `PET_RATIO` | 1.5 | `LAND_SOFT` | 600 px/s |
| `STROKE_MIN_PX` | 24 | `LAND_HARD` | 1600 px/s |
| `STROKE_FAST` | 900 px/s | `EYE_K` / `EYE_C` | 60 / 6 |
| `MASH_RATE` | 5 /s | `EYE_BOUNCE` | 0.5 |
| `IRRITATION_DECAY` | 8 /s | `GRAVITY_EYE` | 120 svg units/s² |
| `REVERSE_PX` | 4 | `EYE_ACCEL` | 0.1 |
| `REST_V` | 40 px/s | `MAX_DT` | 1/30 s |
| `SLEEPY_MS` | 25000 | `ASLEEP_MS` | 60000 |
| `HELD_LONG_MS` | 4000 | `HELD_IRRITATION` | 11 /s |

Pixel values are multiplied by `rockWidth / 200` at runtime so feel is the same on a phone and a monitor. Eye values are
in SVG user units (viewBox 200 wide), so they need no scaling.

## 7. Hosting and deploy

`wrangler.jsonc`:

```jsonc
{
  "$schema": "https://unpkg.com/wrangler/config-schema.json",
  "name": "petrock",
  // set to the day of first build
  "compatibility_date": "2026-12-04",
  // custom_domain makes Cloudflare create the DNS record on deploy
  "routes": [{ "pattern": "petrock.cpwillis.dev", "custom_domain": true }],
  "workers_dev": false,
  "preview_urls": false,
  "observability": { "enabled": true },
  // assets only, no worker script
  "assets": { "directory": "./public", "not_found_handling": "404-page" }
}
```

`public/_headers` (skribbl's set, minus service-worker allowances):

```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  Permissions-Policy: geolocation=(), camera=(), microphone=(), payment=(), usb=(), serial=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data:; connect-src 'self' https://cloudflareinsights.com; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

`frame-ancestors 'none'` replaces `X-Frame-Options`. `form-action 'none'` works because the name form is handled in
JS with `preventDefault`. No inline scripts or styles anywhere; JSON-LD is a non-executed data block.

Caching: Cloudflare's default `max-age=0, must-revalidate` + ETag. Files are tiny and unhashed, so no cache rules,
no build stamping, no version skew handling.

Deploy flow:

- Production: Workers Builds connected to `cpwillis/petrock`, branch `main`, no build command, deploy command
  `npx wrangler@4 deploy` (Cloudflare's default).
- Local: `npx wrangler@4 deploy` with your own login, same result.
- No GitHub Actions deploy and no Cloudflare secrets in GitHub.

## 8. Repo standards

- README: one-line pitch, live link, affiliation line, hobby/no-support line, terms/privacy links, how to play,
  local dev (`npx serve public`), test (`node test.mjs`), deploy. Same shape as skribbl's.
- CONTRIBUTING: no build, no dependencies, no inline style/script (CSP), keep `TUNING` the single place for
  calibration knobs, run `node test.mjs`. No commitment to review.
- SECURITY: report via GitHub private advisories. Threat model: no backend, no secrets, no cookies. Only user input is
  the rock's name: sanitised, rendered with `textContent` only. The one `innerHTML` is the rock markup, built from
  constants and numbers derived from the validated integer seed; any `innerHTML` with user or stored text is a security
  bug. `localStorage` is validated on read. CSP forbids inline code and third-party origins except the analytics beacon.
- Issue templates and PR template modelled on gitfolio's; PR checklist: no new deps or build step, reduced motion
  respected, no horizontal overflow at 375px, keyboard path works, `node test.mjs` passes.
- CI (`.github/workflows/ci.yml`): on push and pull_request, `permissions: contents: read`, actions pinned by full
  SHA with version comment, Node LTS, steps: `node test.mjs`, then `npx --yes wrangler@4 deploy --dry-run` to
  validate config and asset upload without credentials.
- Dependabot: `github-actions` ecosystem only, weekly, grouped. There is no npm manifest.
- Commits: small, lowercase bare subjects, GPG-signed (house style).
- No PII anywhere: no email addresses, no local paths, fictional names only in examples and tests.

## 9. Performance and compatibility

- Budget: HTML + CSS + JS under 24 KB gzipped (64 KB raw), zero web fonts (`system-ui`), zero third-party requests
  except the beacon (deferred).
- Lighthouse mobile: Performance at least 95; Accessibility, Best Practices, SEO 100.
- No layout shift: rock SVG has fixed `viewBox` and sized container, so drawing the rock after JS shifts nothing.
- Rock generation is about 0.25 ms. Stone raster is cached by the browser; measured p95 frame 18.5 ms during a toss
  at 390x844, 3x DPR, 4x CPU throttle.
- Popover: Baseline widely available; no polyfill. Engines without it hide the panels and their buttons.
- Support: last 2 versions of Chrome, Edge, Firefox, Safari; iOS Safari 17+; Android Chrome. Needs Pointer Events,
  ES modules, `:focus-visible`, popover. `dvh` with `vh` fallback.
- SEO and sharing: `<title>petrock</title>`, meta description "a rock with googly eyes. pet it.", canonical,
  OG + Twitter card using `social-card.png`, JSON-LD `WebApplication`, `sitemap.xml`, `robots.txt`.

## 10. Testing

`node test.mjs` (no framework, `node:assert/strict`) against `rock.js`:

- Gesture: synthetic sample streams classify as poke, lift (upward), lift (hold), pet; zig-zag produces N strokes
  with correct speeds; tiny jitter produces none.
- Physics: a dropped body lands, bounces with decreasing height, comes to rest on the floor within 3 s simulated;
  never leaves the bounds under extreme throws and a 1 s `dt` (clamp works); landing speed is reported.
- Pupils: offset never exceeds `R`; returns near target when the body is still.
- Mood: 10 gentle strokes reach `purring`; mashing reaches `annoyed`; hard landing gives `dizzy` then expires;
  idle 25 s gives `sleepy`, 60 s `asleep`; transient beats base mood; affection decay over 48 h halves it.
- Name: bidi override and control characters stripped, whitespace collapsed, emoji counted as one code point,
  25 characters truncated to 24, blank becomes null.
- Storage: garbage JSON, wrong types, NaN, negative pets, unknown `v` all yield a valid default record; seed must be
  an integer 1 to 2^32-1; counts must be whole and non-negative; full record round-trips.
- Restless: held 4 s turns `restless`; a long hold builds irritation to `annoyed` after landing;
  on the floor it only decays.
- Stats: day counts, plurals, fondness bands, rounding of the longest hold.
- Rock: same seed same rock, different seed different rock; across 2000 seeds the outline fits the box and rests on
  the floor, eyes are finite, sized 14 to 22, lie wholly on the stone (r + 3 margin, point in polygon) and do not
  overlap; every stone kind occurs; markup has the ids app.js needs and no `style=`, script or handler attributes;
  turbulence seeds stay small.

Manual QA: iOS Safari, Android Chrome (haptics), desktop Chrome/Firefox/Safari; 375px wide; reduced motion on;
keyboard only; VoiceOver quick pass; storage blocked; Lighthouse run.

## 11. Acceptance criteria

1. Cold load on mid-range mobile shows the visitor's own rock as soon as the module runs, with no layout shift and never
   a different rock first; Lighthouse targets in section 9 met.
2. Poke, lift, pet and throw each react within 100 ms as in 5.3 and 5.5; bubbles per 5.6.
3. Slow stroking makes it purr (squint, purr loop); mashing makes it annoyed; hard throws make it dizzy.
4. Left alone 25 s it gets sleepy, 60 s it sleeps; touching it startles it awake.
5. Naming works, survives reload, shows in title, bubbles and stats; `forget` resets all and brings a different rock.
6. Returning after an hour or more shows a greeting.
7. Everything works with keyboard only and with single taps only (no drag).
8. Reduced motion removes bounce, jolt, shake, wiggle and orbit.
9. CSP reports zero violations in the console; no inline code; `node test.mjs` and CI pass.
10. Repo shows a complete GitHub community profile; no PII in any committed file.
11. Two visitors (two browser profiles) get different rocks; one visitor gets the same rock on every visit.
12. Holding the rock past 4 s gets "put me down" lines every few seconds; the stats panel shows the longest hold.
13. Footer reads `rename` `sound off` `stats` `info`; panels open, close with Esc and outside click, and work by
    keyboard; info links open in a new tab.
