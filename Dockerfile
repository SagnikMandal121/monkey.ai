# syntax=docker/dockerfile:1
# Deploy template for services/api (monorepo build).

FROM node:20-alpine AS build
WORKDIR /app
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json ./packages/core/package.json
COPY services/api/package.json ./services/api/package.json
COPY apps/desktop/package.json ./apps/desktop/package.json
COPY packages ./packages
COPY services ./services

RUN npm ci
RUN npm run build:core && npm run build:api
RUN npm prune --omit=dev
# Ensure the generated Prisma client survives prune.
RUN npx prisma generate --schema services/api/prisma/schema.prisma

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages/core/package.json ./packages/core/package.json
COPY --from=build /app/packages/core/dist ./packages/core/dist
COPY --from=build /app/services/api/package.json ./services/api/package.json
COPY --from=build /app/services/api/dist ./services/api/dist
COPY --from=build /app/services/api/prisma ./services/api/prisma

EXPOSE 8080
VOLUME ["/data"]
CMD ["sh", "-c", "if [ -n \"$DATABASE_URL\" ] && [ \"$STORE_BACKEND\" != \"file\" ]; then npx prisma migrate deploy --schema services/api/prisma/schema.prisma; fi && node services/api/dist/server.js"]
