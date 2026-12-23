# Stage 1: Build do frontend (Vite + Tailwind CSS v4)
FROM node:20-alpine AS builder
WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_FORMSUBMIT_ACTION=https://formsubmit.co/jessica.luiz@maisunifacisa.com.br
ENV VITE_FORMSUBMIT_ACTION=${VITE_FORMSUBMIT_ACTION}
RUN npm run build

# Stage 2: Runtime enxuto e não-root (Express + SQLite better-sqlite3 + dist/)
FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/abcode.db

RUN apk add --no-cache python3 make g++ wget \
  && mkdir -p /app/data

COPY package.json package-lock.json ./
RUN npm ci --omit=dev \
  && node -e "require('better-sqlite3')" \
  && apk del python3 make g++

COPY --from=builder /app/dist ./dist
COPY server ./server
COPY content ./content

RUN chown -R node:node /app /app/data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server/index.js"]
