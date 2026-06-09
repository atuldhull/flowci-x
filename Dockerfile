# ─────────────────────────────────────────────────────────────
# FlowCI X — production image (multi-stage)
# Builds the Next.js app, generates the Prisma client, and runs it.
# SQLite by default; set DATABASE_URL to a Postgres URL for production.
# ─────────────────────────────────────────────────────────────

# 1. Dependencies
FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json* ./
RUN npm ci

# 2. Builder
FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate
RUN npm run build

# 3. Runner
FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="file:./dev.db"
ENV LLM_PROVIDER="mock"
ENV PORT=3003

# Copy the built app + everything needed to run prisma + seed at start.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/src ./src
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/next.config.mjs ./next.config.mjs

EXPOSE 3003

# Create/upgrade the schema, seed demo data, then start.
# (For a persistent DB, mount a volume at /app/prisma and seed once.)
CMD ["sh", "-c", "npx prisma db push --skip-generate --accept-data-loss && npx tsx prisma/seed.ts && npm run start"]
