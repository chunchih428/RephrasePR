# Release packaging only; this does not approve production traffic or local workers.
# Pinned official multi-platform image index, resolved on 2026-12-05.
FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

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
RUN apt-get update && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/.data && chown node:node /app/.data
COPY --from=preview-dependencies --chown=node:node /app/node_modules/ ./node_modules/
COPY --from=builder --chown=node:node /app/src/ ./src/
COPY --chown=node:node tsconfig.json ./tsconfig.json
COPY --chown=node:node schemas/ ./schemas/
COPY --chown=node:node fixtures/repository.json fixtures/checkout-platform.bundle fixtures/valid.reviewstack ./fixtures/
COPY --chown=node:node scripts/validate-reviewstack-worker.ts ./scripts/validate-reviewstack-worker.ts
ENV REVIEW_STACK_DEPLOYMENT_TIER=preview \
    REVIEW_STACK_AGENT_MODE=disabled \
    REVIEW_STACK_DATA_ROOT=/app/.data
USER node

FROM runtime AS production
