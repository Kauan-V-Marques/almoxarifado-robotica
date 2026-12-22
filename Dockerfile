# Single-container image: the API also serves the built web app (one free PaaS service, e.g. Render).
# For local development use docker compose, which runs web (nginx) and API in separate containers.
# Build from the repository root: docker build -t almoxarifado .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w @almox/api -w @almox/web
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/web apps/web
# Production web build: the API is on the same origin, so VITE_API_URL stays empty
RUN npm run build -w @almox/api && npm run build -w @almox/web

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    WEB_DIST_DIR=/app/public
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/drizzle ./drizzle
COPY --from=build /app/apps/web/dist ./public
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3333}/api/health" || exit 1
CMD ["node", "dist/server.cjs"]
