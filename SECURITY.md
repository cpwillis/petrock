# Security

## Reporting

Report vulnerabilities privately through GitHub: **Security > Advisories > Report a vulnerability** on this repository.
Please do not open a public issue for anything exploitable.

Expect an initial response within a week.

## Threat model

petrock is static files. No backend, no Worker script, no accounts, no cookies, no secrets. Realistic risks are narrow:

- **The rock's name** is the only user input. It is sanitised (`sanitizeName` in `public/js/rock.js`: NFC, control and
  bidi characters stripped, 24 code points max) and only ever rendered with `textContent`. The one `innerHTML` is the
  rock markup, built from constants and numbers derived from the validated integer seed; any `innerHTML` with user or
  stored text is a security bug.
- **`localStorage`** can be edited by anyone with devtools on their own machine. `parseRecord` validates every field on
  read and falls back to defaults, so a corrupt record cannot break the page.
- **CSP** (`public/_headers`) allows scripts only from this origin and the Cloudflare Web Analytics beacon (injected by
  Cloudflare at the edge, no token in the repo), no inline code, no framing, no form posts. Loosening it is a security
  change, not a feature.
