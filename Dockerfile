# Maritime runs only the agent. Lovable continues to host the existing dashboard.
FROM node:22-bookworm-slim AS source
WORKDIR /app
COPY agent ./agent
COPY src/lib/simulation-core.mjs src/lib/vireon-case.mjs ./src/lib/
COPY src/lib/vireon.json ./src/lib/vireon.json

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=source /app /app
RUN mkdir -p /data/atenos
ENV NODE_ENV=production
# PORT is injected by Maritime; don't hardcode it or launch through sh -c.
CMD ["node", "agent/server.mjs"]
