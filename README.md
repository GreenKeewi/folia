# Folia — real-time AI voice notes

You talk, Folia writes — structuring your voice into clean notes, summaries,
to-dos, formulas, and diagrams as you speak, then lets you search, replay,
edit, and study everything you've ever recorded.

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
