# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS build-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json ./packages/core/package.json
COPY packages/protocol/package.json ./packages/protocol/package.json
COPY packages/server/package.json ./packages/server/package.json
COPY packages/client/package.json ./packages/client/package.json
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci --no-audit --no-fund

FROM build-deps AS build
COPY tsconfig.json ./
COPY packages ./packages
COPY scripts/prepare-runtime.mjs ./scripts/prepare-runtime.mjs
RUN npm run build
RUN node scripts/prepare-runtime.mjs

FROM node:24-bookworm-slim AS production-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json ./packages/core/package.json
COPY packages/protocol/package.json ./packages/protocol/package.json
COPY packages/server/package.json ./packages/server/package.json
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci --omit=dev --workspace=@monopoly/server --include-workspace-root=false --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4001 DB_PATH=/app/data/monopoly.sqlite
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/runtime/ ./
RUN mkdir -p /app/data
USER root
EXPOSE 4001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "packages/server/dist/index.js"]
