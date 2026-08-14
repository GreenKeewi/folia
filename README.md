# Folia — real-time AI voice notes

Tu parles, Folia écrit : transcription live structurée en notes propres —
to-dos, formules, diagrammes, résumés, tags et flashcards pendant que tu parles.

## Stack
- HTML/CSS/JS vanilla — zéro dépendance, zéro backend
- Web Speech API (transcription live) — Chrome/Edge requis pour le micro
- Web Audio API (waveform réelle)
- localStorage (persistance)
- Heuristiques côté client pour le structuring (to-dos, formules, étapes, définitions, tags)

## Dev
Ouvrir `index.html` dans un navigateur. C'est tout.

## Sécurité
- CSP stricte sans `unsafe-inline` (`vercel.json`)
- Sanitization complète du localStorage avant rendu (`sanitizeNote`/`sanitizeBlock` dans `app.js`)
- Headers : HSTS preload, X-Frame-Options DENY, nosniff, Referrer-Policy no-referrer, Permissions-Policy verrouillée

## Déploiement
Vercel (statique). Push sur `main` = déploiement auto.
