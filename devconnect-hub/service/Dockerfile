FROM node:24-bookworm-slim

WORKDIR /app
COPY github.mjs public-url.mjs server.mjs session.mjs worker.mjs ./
COPY migrations/ ./migrations/
RUN install -d -o node -g node /data

USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
