FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npx tsc && npm prune --omit=dev

FROM node:22-alpine
LABEL io.modelcontextprotocol.server.name="io.github.sparesparrow/mcp-server-join"
LABEL org.opencontainers.image.source="https://github.com/sparesparrow/mcp-server-join"
LABEL org.opencontainers.image.licenses="MIT"
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
ENV JOIN_MCP_HOME=/data NODE_ENV=production
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
ENTRYPOINT ["node", "dist/index.js"]
