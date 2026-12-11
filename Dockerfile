
# ---------- Build stage ----------
FROM node:22-bookworm-slim AS builder

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY prisma ./prisma
COPY prisma7.config.ts ./
COPY tsconfig*.json ./
COPY nest-cli.json ./
COPY src ./src

RUN npx prisma generate

RUN npm run build

# ---------- Production stage ----------
FROM node:22-bookworm-slim AS production

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./

RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma7.config.ts ./

EXPOSE 3000

CMD ["sh", "-c", "echo 'STEP 1: Starting Prisma migrations...' && npx prisma migrate deploy && echo 'STEP 2: Migrations completed. Starting NestJS...' && node dist/src/main.js"]