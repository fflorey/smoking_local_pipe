FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY server/package*.json ./server/
COPY web/package*.json ./web/

RUN npm ci --prefix server && npm ci --prefix web

COPY server ./server
COPY web ./web

RUN npm run build --prefix web && npm run build --prefix server
RUN npm prune --omit=dev --prefix server

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV PORT=3001
ENV STATE_FILE_PATH=/app/data/app-state.json
ENV AUTOSAVE_INTERVAL_MS=0
ENV WEB_DIST_PATH=/app/web/dist

WORKDIR /app

COPY --from=build /app/server/package*.json ./server/
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/web/dist ./web/dist

RUN mkdir -p /app/data && chown -R node:node /app

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
