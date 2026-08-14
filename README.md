# Folia — real-time AI voice notes

You talk, Folia writes — structuring your voice into clean notes, summaries,
to-dos, formulas, and diagrams as you speak, then lets you search, replay,
edit, and study everything you've ever recorded.

> **Proprietary Software** — Copyright © 2026 Théodore Beaupré, operating as ISO NORD CA. All rights reserved.
> This repository is source-available for viewing and evaluation only. It is **not open source**.
> No permission is granted to use, copy, modify, distribute, deploy, sell, or train AI models on this code
> except where expressly authorized in writing by ISO NORD CA.
> Commercial and other licensing requests: info@theo-picture.com — full terms in [LICENSE.md](LICENSE.md).

## Stack
- Vanilla HTML/CSS/JS — zero dependencies, zero backend
- Web Speech API (live transcription) — Chrome/Edge required for mic input
- Web Audio API (real waveform)
- localStorage (persistence)
- Client-side heuristics for structuring (to-dos, formulas, steps, definitions, tags)

## Dev
Open `index.html` in a browser. That's it.

## Security
- Strict CSP with no `unsafe-inline` (`vercel.json`)
- Full localStorage sanitization before rendering (`sanitizeNote`/`sanitizeBlock` in `app.js`)
- Headers: HSTS preload, X-Frame-Options DENY, nosniff, Referrer-Policy no-referrer, locked-down Permissions-Policy

## Deployment
Vercel (static). Push to `main` = automatic deploy.
