# KAF Production Backend API Dockerfile (Railway, Render, Fly.io, AWS, DigitalOcean)
FROM node:22-alpine AS builder
WORKDIR /app

COPY packages/shared/package*.json ./packages/shared/
COPY backend/package*.json ./backend/

RUN npm --prefix packages/shared install --no-audit --no-fund
COPY packages/shared ./packages/shared
RUN npm --prefix packages/shared run build

RUN npm --prefix backend install --no-audit --no-fund
COPY backend ./backend
RUN npm --prefix backend run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/dist-esm ./packages/shared/dist-esm
COPY --from=builder /app/backend/package*.json ./backend/
COPY --from=builder /app/backend/node_modules ./backend/node_modules
COPY --from=builder /app/backend/dist ./backend/dist

RUN mkdir -p /app/backend/uploads /app/backend/data

EXPOSE 4000
CMD ["node", "backend/dist/server.js"]
