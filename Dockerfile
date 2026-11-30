# KTG Bot: the Discord bot builder, as one small image next to a Kitsuden with kon-dc.
#
# It imports nothing from Kitsuden or from kon-dc: it talks to kon-dc's REST routes through its
# own server. The build stage installs and builds; the final image holds only `build/`
# (adapter-node bundles every dependency) on a bare Node, as a non-root user.
#
#   docker build -t kitsuden/ktg-bot:local .
#   docker build --build-arg KTG_BASE=/bot -t kitsuden/ktg-bot:local .   # served under /bot
#
# Runtime settings (none is a secret: KTG Bot holds no credential, it forwards the person's own
# Kitsuden session):
#   KITSUDEN_API_URL    Kitsuden's API as this container reaches it, e.g. http://kitsuden_api:3000
#                       (empty: an in-memory demo)
#   ORIGIN              the public origin KTG Bot is served at (adapter-node)

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# tallao comes from its git repository: git is needed only here.
RUN apk add --no-cache git && pnpm install --frozen-lockfile
COPY . .
ARG KTG_BASE=""
ENV KTG_BASE=${KTG_BASE}
RUN pnpm build

FROM node:22-alpine
WORKDIR /app
# The base path again: the healthcheck asks for the page under it.
ARG KTG_BASE=""
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 KTG_BASE=${KTG_BASE}
COPY --from=build --chown=node:node /app/build ./build
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:3000${KTG_BASE:-}/" >/dev/null || exit 1
CMD ["node", "build"]
