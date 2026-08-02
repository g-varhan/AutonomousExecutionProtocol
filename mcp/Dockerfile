# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
COPY mcp/package*.json ./mcp/

RUN npm install

COPY . .
RUN npm run build
RUN cd mcp && npm run build

# Stage 2: Runtime
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV AEP_DATA_DIR=/data

# Create data directory for persistent recipes
RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src ./src
COPY --from=builder /app/mcp ./mcp

USER node

EXPOSE 3000

CMD ["node", "mcp/dist/server.js", "--http"]
