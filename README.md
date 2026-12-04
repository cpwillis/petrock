# petrock

A rock with googly eyes on a white screen. Pet it, pick it up, throw it, name it. It has feelings about all of that.
No accounts, no backend, everything runs in the browser and remembers you in `localStorage`.

Live at <https://petrock.cpwillis.dev>. Not affiliated with or endorsed by the owner of the PET ROCK trademark.

Hobby project: no support, no warranty, no guarantee of service.
[Terms](https://cpwillis.dev/terms) · [Privacy](https://cpwillis.dev/privacy)

## Playing

- **Your rock**: every visitor gets their own stone, generated from a seed kept in this browser. Same rock every visit.
- **Pet**: rub sideways across the rock (or hover-rub with a mouse). Slow strokes make it purr; frantic ones annoy it.
- **Pick up**: drag it (not sideways), or press and hold. Let go mid-flick to throw it. Hard landings make it dizzy.
- **Poke**: tap it.
- Hold it for more than 4 s and it asks to be put down, getting more irritated the longer you hold on.
- Leave it alone and it gets sleepy, then falls asleep.
- The `poke` `pet` `lift` `toss` buttons do the same without dragging. While lifted, arrow keys move it, a click
  places it, Escape drops it.
- `stats` shows what you have done together and holds `forget this rock`; `info` has source, terms and privacy links.

## Local development

```bash
npx serve public
```

Any static file server works. No `npm install`, no build step, no dependencies. `.claude/launch.json` wires the
same command up for editor and agent previews. To run with the production headers and CSP from `public/_headers`:

```bash
npx wrangler@4 dev
```

One self-check covers `public/js/rock.js` (gestures, physics, mood, stats, rock shapes, name and storage validation):

```bash
node test.mjs
```

Calibration knobs (spec 6.4) live in `TUNING` at the top of `public/js/rock.js`.

## Deployment

Cloudflare Workers static assets, configured in [`wrangler.jsonc`](wrangler.jsonc). Push to `main` and Workers Builds
runs `npx wrangler@4 deploy` (deploy command set in the Cloudflare dashboard, not in this repo). No build command.
Running `npx wrangler@4 deploy` locally against your own login does the same.

## Licence

[MIT](LICENSE)
