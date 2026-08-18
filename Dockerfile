# folia — container image (Next.js standalone output)
# Built for devpush (theo-air, linux/amd64) and any amd64/arm64 Docker host.
#
# Runtime env contract (injected by the platform secret store — never baked
# into the image, never committed):
#   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY   (public)
#   SUPABASE_SERVICE_ROLE_KEY, GROQ_API_KEY, SPEECHMATICS_API_KEY,
#   SPEECHMATICS_RT_URL, RESEND_API_KEY, RESEND_FROM_EMAIL,
#   ADMIN_EMAILS, NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_APP_URL
#
# NEXT_PUBLIC_* values are inlined at BUILD time by Next.js. Pass them as
# build args when public values are allowed in the build environment, or
# rebuild at deploy time otherwise (see ops/DEPLOY.md).

# ---------- deps ----------
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- build ----------
FROM node:26-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Public values are inlined by `next build`; provide via --build-arg or
# docker compose `build.args` when building outside the deploy host.
ARG NEXT_PUBLIC_SUPABASE_URL=""
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=""
ARG NEXT_PUBLIC_SITE_URL=""
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---------- runtime ----------
FROM node:26-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN apk add --no-cache curl
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# non-root
RUN addgroup -S folia && adduser -S folia -G folia \
    && chown -R folia:folia /app
USER folia
EXPOSE 3000
CMD ["node", "server.js"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/api/health" || exit 1
