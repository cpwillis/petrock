# Contributing

PRs and [issues](https://github.com/cpwillis/petrock/issues) are welcome, but there is no commitment to review,
respond, merge, or do it in any timeframe. See the [README](README.md) for the no-support position.

Fork, branch, change, run `node test.mjs`, open a PR saying what and why.

Constraints, in rough order of how likely you are to trip on them:

- Plain HTML, CSS and browser JS. A change that needs `npm install` or a build step will not be merged.
- No inline `<script>`, `<style>` or `style=""` attributes: the CSP in `public/_headers` blocks them. Setting
  `element.style` from JS is fine.
- Logic goes in `public/js/rock.js` (pure, no DOM, tested); DOM and side effects go in `public/js/app.js`.
- Calibration knobs (spec 6.4) go in `TUNING`.
- User or stored text uses `textContent`, never `innerHTML`. The one `innerHTML` is the rock markup, built from
  constants and numbers derived from the validated integer seed; `innerHTML` with user or stored text is a security bug.
- Respect `prefers-reduced-motion`, keep the keyboard and button path working, no horizontal overflow at 375px.
- Original art and copy only. Do not use the Pet Rock brand, packaging or manual.
