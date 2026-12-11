# syntax=docker/dockerfile:1

FROM node:22-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS builder
COPY . .
# The public APK is reconstructed from source-controlled text chunks and
# verified before the image is built; signing credentials never enter the image.
RUN cat apps/web/apk-src/courier.apk.b64.* | base64 -d > apps/web/public/sharefast-courier-android.apk \
 && echo "b2e7e84ba338d50dcb87fd55a0c34afcf09b2fa264253e92ded572fb49d4c35c  apps/web/public/sharefast-courier-android.apk" | sha256sum -c -
RUN pnpm install --frozen-lockfile
# Enforce local quality gates even before GitHub Actions can be enabled.
# Embedded PostgreSQL tests do not connect to the production DATABASE_URL.
RUN pnpm lint && pnpm test
RUN pnpm --filter @el7bboB/web... build
RUN pnpm typecheck

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public
EXPOSE 3000
ENV PORT=3000
# Without this, the standalone server binds to localhost only, which Railway's
# external healthcheck cannot reach, causing "service unavailable" forever.
ENV HOSTNAME="0.0.0.0"
CMD ["node", "apps/web/server.js"]
