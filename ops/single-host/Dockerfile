# Release packaging only; this does not approve production traffic or local workers.
# Pinned official multi-platform image index, resolved on 2026-12-05.
FROM node:22-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk upgrade --no-cache \
    && apk add --no-cache openssl ca-certificates zlib libgcc libstdc++

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
COPY ops/next-lint-glob/ ./ops/next-lint-glob/
RUN npm ci --legacy-peer-deps

FROM dependencies AS builder
ENV REVIEW_STACK_STANDALONE=1 \
    REVIEW_STACK_DEPLOYMENT_TIER=production \
    REVIEW_STACK_GITHUB_MODE=disabled \
    REVIEW_STACK_HOSTED_AGENT_MODE=disabled
COPY next.config.ts tsconfig.json ./
COPY src/ ./src/
COPY schemas/ ./schemas/
COPY fixtures/repository.json ./fixtures/repository.json
RUN npm run build

FROM base AS preview-dependencies
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
COPY ops/next-lint-glob/ ./ops/next-lint-glob/
RUN npm ci --omit=dev --legacy-peer-deps

FROM base AS runtime
# Runtime entrypoints invoke Node directly. Do not ship unused package-manager trees.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    REVIEW_STACK_DEPLOYMENT_TIER=production \
    REVIEW_STACK_GITHUB_MODE=disabled \
    REVIEW_STACK_HOSTED_AGENT_MODE=disabled
ARG RELEASE_SHA
LABEL org.opencontainers.image.revision=$RELEASE_SHA
RUN test -n "$RELEASE_SHA" && test ${#RELEASE_SHA} -eq 40 \
    && ! printf '%s' "$RELEASE_SHA" | grep -q '[^0-9a-f]' \
    && mkdir -p /app/.next/cache && chown node:node /app/.next/cache
COPY --from=builder --chown=node:node /app/.next/standalone/ ./
COPY --from=builder --chown=node:node /app/.next/static/ ./.next/static/
COPY --chown=node:node LICENSE ./LICENSE
USER node
EXPOSE 3000
CMD ["node", "server.js"]

# Opt-in, synthetic fixture preview. Production remains the default final target.
FROM runtime AS fixture-preview
USER root
RUN apk add --no-cache git \
    && mkdir -p /app/.data && chown node:node /app/.data
COPY --from=preview-dependencies --chown=node:node /app/node_modules/ ./node_modules/
COPY --from=builder --chown=node:node /app/src/ ./src/
COPY --chown=node:node tsconfig.json ./tsconfig.json
COPY --chown=node:node schemas/ ./schemas/
COPY --chown=node:node fixtures/repository.json fixtures/checkout-platform.bundle fixtures/valid.reviewstack ./fixtures/
COPY --chown=node:node scripts/validate-reviewstack-worker.ts ./scripts/validate-reviewstack-worker.ts
COPY --chown=node:node scripts/check-prisma-runtime.ts ./scripts/check-prisma-runtime.ts
COPY --chown=node:node prisma/ ./prisma/
ENV REVIEW_STACK_DEPLOYMENT_TIER=preview \
    REVIEW_STACK_AGENT_MODE=disabled \
    REVIEW_STACK_DATA_ROOT=/app/.data
USER node

FROM runtime AS production
