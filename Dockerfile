# H2 Live Sensors — production image
FROM node:20-alpine

WORKDIR /app

# Install dependencies first (better layer cache)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# App source
COPY server ./server
COPY scripts ./scripts
COPY index.html history.html login.html ./
COPY app.js history.js login.js styles.css login.css ./

# Persistent data lives on a volume mounted at /data
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATA_DIR=/data

RUN mkdir -p /data

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server/index.js"]
