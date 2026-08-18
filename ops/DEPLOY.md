# Deploying folia

## Image

`Dockerfile` builds a three-stage image (deps → build → runtime) on
`node:26-alpine` with Next.js **standalone** output (`output: "standalone"`
in `next.config.ts`). Runtime stage runs as non-root user `folia`, exposes
`3000`, and ships a container `HEALTHCHECK` hitting `/api/health`.

```sh
docker build -t folia-web:local .
```

## The env contract

Runtime env (injected by the platform secret store — never baked into the
image, never committed):

| Variable | Scope | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | **inlined at build time** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | **inlined at build time** |
| `NEXT_PUBLIC_SITE_URL` | public | **inlined at build time** |
| `NEXT_PUBLIC_APP_URL` | server runtime | used for redirects/links |
| `SUPABASE_SERVICE_ROLE_KEY` | secret | server-side Supabase access |
| `GROQ_API_KEY` | secret | transcription/LLM |
| `SPEECHMATICS_API_KEY` | secret | STT |
| `SPEECHMATICS_RT_URL` | optional | realtime STT endpoint override |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | secret | transactional email |
| `ADMIN_EMAILS` | config | comma-separated admin list |
| `WAITLIST_INVITE_WEBHOOK_SECRET` | secret | waitlist invite webhook |

**Key point:** `NEXT_PUBLIC_*` variables are substituted into the client
bundle when `next build` runs, not at container start. The Dockerfile
accepts them as build args. Two valid patterns:

1. **Build on the deploy host** (devpush): pass the public values as build
   args from the platform, secrets as runtime env. Public values are not
   secrets (they ship in the client bundle by design).
2. **Prebuilt image promoted between environments**: keep the image
   environment-agnostic and accept that public values were fixed at build.
   Rebuild if they change.

Secrets (`service_role`, Groq, Speechmatics, Resend) are **runtime-only**
env. They must arrive via the platform secret store / deploy-time injection.
Never in the repo, never in chat, never in image layers.

## Local verification

```sh
export NEXT_PUBLIC_SUPABASE_URL=...      # public values from your env
export NEXT_PUBLIC_SUPABASE_ANON_KEY=...
docker compose up --build
curl -fsS http://localhost:3000/api/health
```

`compose.yaml` is the reference shape: one web service, traefik labels for
ingress (`folia-staging.iso-nord.ca` placeholder), healthcheck on
`/api/health`.

## devpush (theo-air) staging checklist

1. Build the image on the host (or pull from the registry devpush uses).
2. Register the app in devpush with the traefik label contract above.
3. Inject secrets through devpush's secret store — not compose files that
   live in git.
4. Verify: `GET /api/health` → 200, `GET /` → 200/redirect,
   logs clean in Loki.
