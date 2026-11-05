# Stage 1: Build Frontend and Backend
FROM node:22-alpine AS builder

WORKDIR /app

# Copy root and package files
COPY package.json .node-version ./
COPY server/package.json ./server/
COPY client/package.json ./client/

# Install dependencies
RUN npm --prefix server install
RUN npm --prefix client install

# Copy source code and data
COPY data ./data
COPY server ./server
COPY client ./client

# Build both client and server
RUN npm --prefix client run build
RUN npm --prefix server run build
RUN node server/dist/scripts/importBusyMasters.js || true

# Stage 2: Production Runner
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

# Copy root package.json
COPY package.json ./

# Copy compiled server, physical data, and node_modules
COPY --from=builder /app/data ./data
COPY --from=builder /app/server/data ./server/data
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/package.json ./server/

# Copy compiled client build (served statically by Express)
COPY --from=builder /app/client/dist ./client/dist

# Ensure directories exist
RUN mkdir -p server/data server/uploads

EXPOSE 5000

CMD ["node", "server/dist/index.js"]
