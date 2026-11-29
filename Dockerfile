# Stage 1: Build Frontend PWA
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Backend + Static PWA Server
FROM node:22-alpine
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000
ENV GEMINI_MODEL=gemini-3.1-flash-lite
ENV CLIENT_URL=http://localhost:5000

COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1

CMD ["node", "backend/src/server.js"]
