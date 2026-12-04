# Contributing

Hobby project, no support: PRs and issues welcome, but no commitment to review, respond or merge, on any timeframe.

## Local development

```bash
npx serve public
```

Any static file server works: no `npm install`, no build step, no dependencies. `.claude/launch.json` runs the same
command for editor and agent previews. With the production headers and CSP from `public/_headers`:

```bash
npx wrangler@4 dev
```

Self-check for `public/js/rock.js` (gestures, physics, mood, stats, rock shapes, name and storage validation):

```bash
node test.mjs
```

## Deployment

Cloudflare Workers static assets, configured in `wrangler.jsonc`, no build command. Pushes to `main` deploy through
Workers Builds, which runs `npx wrangler@4 deploy` (set in Cloudflare, not this repo).

## Pull requests

Fork, branch, change, run `node test.mjs`, open a PR saying what and why.

Constraints, in rough order of how likely you are to trip on them:

- Plain HTML, CSS and browser JS. A change that needs `npm install` or a build step will not be merged.
- No inline `<script>`, `<style>` or `style=""` attributes: the CSP in `public/_headers` blocks them. Setting
  `element.style` from JS is fine.
- Logic goes in `public/js/rock.js` (pure, no DOM, tested); DOM and side effects go in `public/js/app.js`.
- Calibration knobs go in `TUNING` at the top of `public/js/rock.js`.
- User or stored text uses `textContent`, never `innerHTML`. The one `innerHTML` is the rock markup, built from
  constants and numbers derived from the validated integer seed; `innerHTML` with user or stored text is a security bug.
- Respect `prefers-reduced-motion`, keep the keyboard and button path working, no horizontal overflow at 375px.
- Original art and copy only, no monetisation. Do not use the Pet Rock brand, packaging or manual. The name is always
  lowercase `petrock`, never with ®/™.
