# Build from the root of the repository: docker build -f web/Dockerfile .
# One image, two uses: the web app (default command) and the import (see compose.yaml).
FROM node:24.24.0-slim AS base
WORKDIR /app

FROM base AS manifests
RUN npm install --global pnpm@12.31.0
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json web/
COPY nextjs-guardrails/package.json nextjs-guardrails/

FROM manifests AS build
RUN pnpm install --frozen-lockfile --ignore-scripts --filter web
COPY nextjs-guardrails/configs nextjs-guardrails/configs
COPY web web
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --dir web exec next build && rm -rf web/.next/cache

FROM manifests AS dependencies
RUN pnpm install --frozen-lockfile --ignore-scripts --filter web --prod

FROM base
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=dependencies /app/node_modules node_modules
COPY --from=dependencies /app/web/node_modules web/node_modules
COPY nextjs-guardrails/configs/tsconfig nextjs-guardrails/configs/tsconfig
COPY db/migrations db/migrations
COPY web/package.json web/tsconfig.json web/next.config.ts web/
COPY web/messages web/messages
COPY web/src web/src
COPY --from=build /app/web/.next web/.next
WORKDIR /app/web
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start"]
