# Contributing

Hobby project, no support: PRs and issues welcome, no commitment to review, respond or merge.

## Local development

```bash
npx serve public
```

Any static file server works. `.claude/launch.json` runs the same command for editor and agent previews.
With the production headers and CSP from `public/_headers`:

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

Fork, branch, run `node test.mjs`, open a PR. Constraints:

- Plain HTML, CSS and browser JS: no dependencies, no build step. A change that needs either will not be merged.
- No inline `<script>`, `<style>` or `style=""` attributes: the CSP in `public/_headers` blocks them. Setting
  `element.style` from JS is fine.
- Logic goes in `public/js/rock.js` (pure, no DOM, tested); DOM and side effects go in `public/js/app.js`.
- Calibration knobs go in `TUNING` at the top of `public/js/rock.js`.
- User or stored text uses `textContent`, never `innerHTML`; the rock markup is the one exception (see `SECURITY.md`).
- Respect `prefers-reduced-motion`, keep the keyboard and button path working, no horizontal overflow at 375px.
- Original art and copy only, no monetisation. Do not use the Pet Rock brand, packaging or manual. The name is always
  lowercase `petrock`, never with ®/™.
