# Multi-stage image (ARQ-01-API §7): the final image has only the compiled code and the production
# dependencies. Base image with a fixed tag, no secrets inside (SEC-WEB-04); configuration arrives through
# environment variables.

# ---- build: all dependencies, Prisma Client and the compiled code ----------------------------------
FROM node:26.13.1-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npx prisma generate && npm run build

# ---- production dependencies only (the Prisma CLI is one: `migrate deploy` runs at startup) --------
FROM node:26.13.1-alpine AS dependencies
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---- runtime ---------------------------------------------------------------------------------------
FROM node:26.13.1-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
# Swagger in /docs is generated from the contract at runtime (TEC-05), so the contract travels with the code.
COPY docs/contracts ./docs/contracts

# The process does not run as root.
USER node
EXPOSE 3000

# `GET /health` answers 200 only when the API and the database do (RF-92). Node has fetch, so no extra tool.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Apply the migrations, publish the levels bundled in the app (D-61), then start the API. A failed step stops the
# container. `exec` makes Node PID 1 so it receives SIGTERM (shutdown hooks).
CMD ["sh", "-c", "npx --no-install prisma migrate deploy && node dist/seed.js && exec node dist/main.js"]
