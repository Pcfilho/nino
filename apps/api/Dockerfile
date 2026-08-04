#
# Validar build com:
#   docker build -f apps/api/Dockerfile -t nino-api .   (rodar na RAIZ do monorepo)
#
# Multi-stage, pnpm monorepo. Builda @nino/shared + @nino/api e empacota só prod via `pnpm deploy`.
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH="/pnpm:$PATH" CI=true
RUN corepack enable
WORKDIR /repo

# --- deps (camada cacheável: só manifests + lockfile) ---
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile

# --- build (shared → api) + bundle prod ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @nino/shared build \
 && pnpm --filter @nino/api build \
 && pnpm --filter @nino/api deploy --prod --legacy /app
# `pnpm deploy --legacy` copia dist + @nino/shared (built) + deps de prod p/ /app
# (--legacy: workspace não-injetado, exigido pelo pnpm 10+).

# --- runtime (só /app, sem devDeps) ---
FROM base AS runtime
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=build /app ./
EXPOSE 8080
# Cloud Run injeta PORT; main.ts lê process.env.PORT.
CMD ["node", "dist/main.js"]
