# One-off task image: `db-admin create <slug>` etc. Node 24 runs the TypeScript directly.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
USER node
ENTRYPOINT ["node", "src/index.ts"]
