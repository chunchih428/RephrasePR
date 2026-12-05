# Release packaging only; this does not approve production traffic or local workers.
# Pinned official multi-platform image; verified amd64 manifest on 2026-10-11.
FROM node:22-bookworm-slim@sha256:c3de60bf2f9dd0ac6370e6117950ff62d6e339527e7472301c9c78a017978392 AS base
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
USER node
EXPOSE 3000
CMD ["node", "server.js"]
