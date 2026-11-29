# Recall — one image: API + Telegram bot + Mini App (served at /app/).
# Build from the repo root:  docker build -t recall .

FROM node:22-alpine AS miniapp
WORKDIR /src/telegram-app
COPY telegram-app/package.json telegram-app/package-lock.json ./
RUN npm ci
COPY telegram-app/ ./
RUN npm run build

FROM node:22-alpine AS backend
WORKDIR /src/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 MINIAPP_DIR=/app/public
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=backend /src/backend/dist ./dist
COPY --from=miniapp /src/telegram-app/dist ./public
COPY backend/supabase ./supabase
COPY backend/site ./site
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
