# petrock: spec

Status: approved, not yet built.

A white screen with one rock with googly eyes. You can pet it, pick it up, throw it and name it. It has feelings about
all of that and shows them. Live at `https://petrock.cpwillis.dev`, served as Cloudflare Workers static assets from the
public repo `cpwillis/petrock`.

## 1. Goals and non-goals

Goals

- One-gimmick web toy that is charming within 5 seconds and still rewarding at 5 minutes.
- Three distinct verbs with distinct reactions: pet (stroke), lift (drag and throw), poke (tap).
- Emotional feedback through eyes, brows, cheeks, speech bubbles, synth sounds and haptics.
- Remembers its name, how often it has been petted, and when you were last here (this device only).
- Same house style as `skribbl` and `website`: plain HTML/CSS/JS, no build step, no dependencies, one
  `node test.mjs` self-check, `wrangler.jsonc` with a `custom_domain` route.
- Public-repo hygiene: full GitHub community profile, CI, pinned actions, strict CSP, WCAG 2.2 AA.

Non-goals (add when there is a reason)

- Accounts, sync across devices, leaderboards, any backend or Worker script.
- Care-sim mechanics (hunger, stats, death). Prior art shows they turn a toy into a chore.
- PWA, service worker, offline. Nothing to cache beyond what HTTP already does.
- Dark mode. The brief is a white screen. `color-scheme: light` is pinned.
- Multiple rocks, accessories, procedural rock shapes, i18n.
- iOS haptics via the hidden `<input type=checkbox switch>` hack. Undocumented, has already broken once.

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Feedback channels | Eyes + brows + cheeks, speech bubbles, Web Audio synth sounds, `navigator.vibrate` haptics |
| Memory | Name your rock, plus pets, affection, first/last seen, mute flag. `localStorage` only |
| Drop behaviour | Gravity, wall/floor bounce, throw on release; landing speed drives the reaction |
| Analytics | Cloudflare Web Analytics (cookieless); the edge injects the beacon, no token in the repo |
| Hosting | Workers static assets, not legacy Pages (Cloudflare's current path for new static sites) |
| Tooling | `wrangler@4` + `wrangler.jsonc`. The new `cf` CLI is still beta, so not adopted |
| Policies | Footer links to shared `https://cpwillis.dev/terms` and `/privacy`; no per-site policy pages |
| Action row | `pet` `lift` `toss` always visible, quiet styling; doubles as onboarding |
| Sound default | On, low volume, starts on first touch; footer toggle mutes sound and haptics |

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
- README and footer carry "Not affiliated with the Pet Rock brand."
- All art and copy original. No reference to the 1975 box, carrying case or owner's manual.
- No monetisation of any kind.

## 5. Experience

### 5.1 Scene

- Full-viewport stage, `#fff`, `100dvh` (fallback `100vh`), no scroll; first-paint text only in action row and footer.
- Invisible floor at 68% of stage height, raised when needed to stay 8px above the top of the controls (short or
  landscape viewports, name form open, large text), but never closer than one rock height to the top. Soft grey
  ellipse shadow under the rock; shrinks and fades as the rock rises.
- Rock width `clamp(140px, 34vmin, 300px)`, centred horizontally, resting on the floor.
- Below the floor: action row (`pet` `lift` `toss`), then footer. Both lowercase, quiet, text-only, AA contrast
  (`#5f5f5f` on white, 6.4:1).
- Footer: `petted 132 times · rename · sound on · forget · source · terms · privacy`, plus the affiliation line.
- `<noscript>`: the static rock still renders (inline SVG) with "This rock needs JavaScript to have feelings."

### 5.2 The rock

- Inline SVG in `index.html` (renders before JS, no request, styleable by class).
- Original hand-drawn path: lumpy, slightly wider than tall, mid-grey with a subtle top highlight and a few
  darker speckles. No outline-heavy cartoon style; it should read as a real rock that happens to have eyes.
- Two googly eyes, slightly different sizes (left about 10% bigger) for charm. White sclera, 2px dark ring,
  black pupil about 45% of sclera diameter.
- Expression parts, all SVG groups toggled by a `data-mood` attribute on the root plus CSS transitions:
  - Upper eyelids: grey shapes clipped to each sclera with a dark lid edge, `translateY` from open to half.
    Closed = upper lid edge meets the raised lower lid just below centre (asleep, oof, blink).
  - Lower lids: for the happy squint (arc pushes up from below).
  - Brows: two short rounded strokes above the eyes; rotate and translate per mood; hidden at neutral.
  - Cheeks: two pink ovals, opacity 0 by default, fade in for happy/purring.
- No mouth. Emotion lives in eyes, brows, cheeks, bubbles and body motion.
- CSP has `style-src 'self'`, so no `style=""` attributes in the SVG. Classes only.

### 5.3 Verbs and gesture rules

All input is Pointer Events with `setPointerCapture`, one codepath for mouse, pen and touch. `touch-action: none`
on the rock only, so the rest of the page still pinch-zooms.

| Verb | Input | Rule |
|---|---|---|
| Poke | Press on rock, release | Release within `TAP_MS` and moved less than `TAP_PX` |
| Lift | Press on rock, then drag or hold | Travel over `LIFT_PX` in any direction that is not mostly sideways, or held still for `HOLD_MS` |
| Pet (touch/pen, or mouse with button) | Press on rock, rub sideways | Horizontal travel over `PET_PX` with `abs(dx) > PET_RATIO * abs(dy)` first. Rock stays on the floor |
| Pet (mouse hover) | Rub over rock, no button | Counted the same way, from hover `pointermove` while over the rock |
| Drop / throw | Release while lifted | Velocity from the last `THROW_WINDOW_MS` of samples, capped at `THROW_MAX` |

A stroke is a run of horizontal movement between two direction reversals (a reversal needs `REVERSE_PX` of backtrack, so
jitter is ignored), at least `STROKE_MIN_PX` long. Speed is length over duration. Gentle: under `STROKE_FAST`. Fast
strokes, or over `MASH_RATE` strokes per second, count as mashing.

While lifted: rock scales to 1.05, tilts up to ±15° from horizontal velocity, eyes go wide, pupils swing against
acceleration. On release it falls under gravity, bounces off walls, ceiling and floor with restitution, slides with
floor friction, and settles. Tilt eases back to 0 on landing. No full spins.

Landing reaction by vertical impact speed: under `LAND_SOFT` content, up to `LAND_HARD` "oof" (squash, brows down),
above `LAND_HARD` dizzy (pupils orbit for 2.5 s, wobbly brows).

Non-drag alternatives (WCAG 2.5.7 and keyboard), in the action row:

- `pet`: one gentle stroke animation and its reaction per activation.
- `lift`: rock rises to 40% height in the held state; label becomes `drop`. While held this way, clicking or
  tapping anywhere on the stage drops it at that x (G219 click-to-place); arrow keys move it by 5% of stage width;
  `drop` or Escape lets it fall.
- `toss`: throws the rock in a random up-and-sideways direction at medium speed.

### 5.4 Pupils

Each pupil is a 2D offset `p` inside radius `R = scleraR - pupilR`:

```
a = -K * (p - target) - C * v - bodyAccel + GRAVITY_EYE * down
v += a * dt;  p += v * dt
if |p| > R: p = R * p/|p|; reflect radial component of v with restitution EYE_BOUNCE
```

- `bodyAccel` is the rock's acceleration this frame, so pupils lag and slosh when it is dragged or lands.
- `target`: centre by default; when the rock is resting and a mouse hovers the stage, a point toward the cursor
  (eyes follow you). On touch, toward the last touch point for 1.5 s.
- Dizzy overrides `target` with a circular orbit.

### 5.5 Mood model

Two scalars plus timers, all in a pure module.

- `affection` 0..100, persisted. On load it decays with elapsed time: `a *= 0.5 ** (hoursAway / 48)`.
- `irritation` 0..100, session only, decays `IRRITATION_DECAY` per second.
- `idleFor`: seconds since the last interaction.
- `transient`: a short override with an expiry (`startled`, `oof`, `dizzy`, `greeting`).

| Event | Effect |
|---|---|
| Gentle stroke | `affection += 4`, `irritation -= 2`, pets += 1 |
| Fast stroke or mashing | `irritation += 12`, `affection += 0.5`, pets += 1 |
| Poke | `irritation += 6`, transient `startled` 0.6 s. Three pokes in 2 s: `irritation += 20` |
| Soft landing | `affection += 1` |
| Oof landing | `irritation += 10`, transient `oof` 1 s |
| Dizzy landing | `irritation += 25`, transient `dizzy` 2.5 s |
| Any interaction while asleep | transient `startled`, then `sleepy` for 3 s |
| Load after 1 h or more away, or tab visible after 5 min or more hidden | transient `greeting` 2.5 s |

Displayed mood, first match wins:

1. `transient` if not expired
2. `held` while lifted, `flying` while airborne after a throw
3. `asleep` if `idleFor >= 60`, `sleepy` if `idleFor >= 25`
4. `annoyed` if `irritation >= 50`
5. `purring` if a gentle stroke happened in the last 1.5 s and `affection >= 40`
6. `happy` if `affection >= 60`
7. `content` if `affection >= 30`
8. `neutral`

Expression table:

| Mood | Lids | Brows | Cheeks | Pupils | Sound | Haptic |
|---|---|---|---|---|---|---|
| neutral | open, random blink every 2 to 6 s | hidden | off | physics | none | none |
| content | open, slower blinks | relaxed | off | physics | none | none |
| happy | happy squint | raised | on | physics | soft chirp on entry | none |
| purring | happy squint, deeper | raised | on | settle down-centre | purr loop while stroking | `[6, 60]` pulses while stroking |
| annoyed | half | angled in | off | glance away | low grumble on entry | `[30]` |
| startled | wide | high | off | snap to centre | squeak | `[10]` |
| held | wide | high | off | physics, sloshy | pop on pickup | `[8]` |
| flying | wide | high | off | physics | whoosh scaled by speed | none |
| oof | squeezed shut briefly | down | off | physics | thud | `[25]` |
| dizzy | half | wobbly | off | orbit | descending warble | `[40, 30, 40]` |
| sleepy | half, slow blinks | relaxed | off | drift down | none | none |
| asleep | closed | hidden | off | hidden | soft snore every 4 s | none |
| greeting | wide then happy | raised | on | toward centre | two-note chirp | `[10, 40, 10]` |

Every haptic has a visual twin (shake, squash or blink), so iOS loses nothing important.

### 5.6 Speech bubbles

- One bubble at a time, above the rock, follows it, 2.5 s, fades. Lowercase, deadpan, short.
- Shown on mood entry with probability 0.6, and at most one every 4 s, except transients which always show.
- Lines picked at random from a per-mood pool without immediate repeats. `{name}` substitutes the name or "rock".
- Example pool (final copy written at build time, original only):
  - content: "this is fine." / "rock solid."
  - purring: "prrr" / "more of that" / "{name} approves"
  - annoyed: "gently." / "i am a rock, not a drum"
  - startled: "!" / "hey"
  - held: "whoa" / "i can see my spot from here"
  - dizzy: "which way is down" / "i saw bedrock"
  - asleep: "zz" / "zzz"
  - greeting: "you came back." / "it's been 3 days. i didn't move."
- Rendered with `textContent` only. The same text goes to the live region (5.9).

### 5.7 Naming

- First visit: after the 5th gentle stroke, a small inline form appears above the action row:
  "it seems to like you. name it?" `[input] [save] [not now]`. Not a modal, does not block the rock.
- `not now` stops automatic prompting for good. `rename` in the footer opens it any time.
- Input: `maxlength=24`, `autocomplete=off`, `enterkeyhint=done`, `spellcheck=false`, visible `<label>`.
- Sanitise: NFC normalise, strip `\p{C}` (control and format characters, including bidi overrides), collapse
  whitespace, trim, keep the first 24 code points. Empty means no name.
- On save: greeting bubble "{name}. i like it.", `document.title` becomes `{name} · petrock`,
  rock `aria-label` uses the name.
- The name never leaves the device and is never put in a URL.

### 5.8 Memory

One `localStorage` key, `petrock`, JSON:

```json
{ "v": 1, "name": null, "pets": 0, "affection": 0, "firstSeen": 0, "lastSeen": 0, "muted": false, "namePrompted": false }
```

- Every field is validated on read (type, range, finite numbers); a bad field falls back to its default, an unknown
  `v` resets the whole record. A corrupt value never throws.
- All access wrapped in `try/catch`. If storage is unavailable the toy runs stateless and says nothing about it.
- Writes debounced 1 s, plus a flush on `visibilitychange` to hidden and on `pagehide`.
- Another tab's write (`storage` event) replaces this tab's record and affection, so an older tab never overwrites
  newer data or undoes `forget`.
- `forget` in the footer: native `confirm("forget {name}? this can't be undone.")`, then removes the key and reloads.

### 5.9 Sound, haptics, motion

- Sound: one `AudioContext`, created on the first pointerdown or button press. Every sound is synthesised
  (oscillators, filtered noise, gain envelopes); no audio files. Master gain low (0.15). Purr is filtered noise
  amplitude-modulated at about 25 Hz. Toggle `sound on/off` in the footer, persisted as `muted`; it also mutes haptics.
- Haptics: `if ('vibrate' in navigator)` only. Patterns from the expression table. Never more than one call per 150 ms.
- `prefers-reduced-motion: reduce`: no throw (release drops straight down, short ease, no bounce), no squash or
  shake, pupils heavily damped with no orbit (dizzy shown by brows and bubble), bubble fade only. Evaluated live via
  `matchMedia(...).addEventListener('change', ...)`.

### 5.10 Accessibility

- Rock: `role="img"`, `aria-label="{name or 'a rock'} with googly eyes, {mood}"`, updated on mood change. Not a
  tab stop; the action row is the interactive path.
- Action row and footer are real `<button>`s and `<a>`s with visible `:focus-visible` rings.
- Visually hidden `<p aria-live="polite" aria-atomic="true">` receives bubble text and mood changes
  ("{name} is purring."), throttled to one per 2 s, deduped.
- Targets at least 24×24 CSS px (SC 2.5.8). No information by colour alone. Text resizes to 200% without loss.
- Single-pointer non-drag alternatives for every drag (5.3). No time limits. Nothing flashes more than 3 per second.

### 5.11 Lifecycle and edge cases

- Animation loop on `requestAnimationFrame` runs only while something moves (rock not at rest, pupils not settled,
  dizzy orbit). At rest the page is idle; blinks and snores are `setTimeout`s.
- `dt` clamped to 1/30 s so a slow frame or tab switch cannot tunnel the rock through the floor.
- Tab hidden: loop stops, time recorded. Visible again: idle timers advance by the gap, greeting if 5 min or more.
- Resize, orientation change and controls resize (name form, count, text size): recompute floor and walls, clamp
  the rock inside, snap to floor if resting.
- `pointercancel` and `lostpointercapture` behave like release with zero velocity.
- Multi-touch: only the first pointer on the rock counts until it is released.
- Context menu and text selection suppressed on the rock only (`user-select: none`, `contextmenu` prevented).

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
  index.html             markup, inline SVG rock, meta, OG, JSON-LD
  404.html               the rock, eyes closed, "nothing here. not even a pebble." link home
  _headers               security headers and CSP
  robots.txt             allow all, sitemap link
  sitemap.xml            one URL
  favicon.svg            rock with eyes
  apple-touch-icon.png   180x180
  social-card.png        1200x630, made once from the same SVG and committed
  css/style.css
  js/rock.js             pure: gesture classifier, body physics, pupil springs, mood model, name sanitiser,
                         storage record validation. No DOM, no globals, ES module exports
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
| `TAP_MS` | 200 | `GRAVITY` | 2400 px/s² |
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
  constants, run `node test.mjs`. No commitment to review.
- SECURITY: report via GitHub private advisories. Threat model: no backend, no secrets, no cookies. Only user input is
  the rock's name: sanitised, rendered with `textContent` only; any `innerHTML` with user or stored data is a security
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

- Budget: HTML + CSS + JS under 20 KB gzipped (60 KB raw; the prototype is 14.7 KB / 44 KB), zero web fonts
  (`system-ui`), zero third-party requests except the beacon (deferred).
- Lighthouse mobile: Performance at least 95; Accessibility, Best Practices, SEO 100.
- No layout shift: rock SVG has fixed `viewBox` and sized container.
- Support: last 2 versions of Chrome, Edge, Firefox, Safari; iOS Safari 16+; Android Chrome. Needs Pointer Events,
  ES modules, `:focus-visible`. `dvh` with `vh` fallback.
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
- Storage: garbage JSON, wrong types, NaN, negative pets, unknown `v` all yield a valid default record.

Manual QA: iOS Safari, Android Chrome (haptics), desktop Chrome/Firefox/Safari; 375px wide; reduced motion on;
keyboard only; VoiceOver quick pass; storage blocked; Lighthouse run.

## 11. Acceptance criteria

1. Cold load on mid-range mobile shows the rock before JS executes; Lighthouse targets in section 9 met.
2. Poke, lift, pet, throw each trigger their distinct expression, bubble and sound within 100 ms.
3. Slow stroking makes it purr (squint, cheeks, purr loop); mashing makes it annoyed; hard throws make it dizzy.
4. Left alone 25 s it gets sleepy, 60 s it sleeps; touching it startles it awake.
5. Naming works, survives reload, shows in title and bubbles; `forget` resets everything.
6. Returning after an hour or more shows a greeting.
7. Everything works with keyboard only and with single taps only (no drag).
8. Reduced motion removes bounce, squash, shake and orbit.
9. CSP reports zero violations in the console; no inline code; `node test.mjs` and CI pass.
10. Repo shows a complete GitHub community profile; no PII in any committed file.
