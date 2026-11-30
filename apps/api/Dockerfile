FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
RUN pnpm install --frozen-lockfile --filter @vs/api...
COPY apps/api apps/api
RUN pnpm --filter @vs/api exec prisma generate \
  && pnpm --filter @vs/api build
WORKDIR /repo/apps/api
ENV NODE_ENV=production
EXPOSE 5000
CMD ["node", "dist/main.js"]
