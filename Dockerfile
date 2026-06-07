# --- builder ---
FROM node:20-alpine AS builder
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages packages
COPY services/api services/api
COPY apps/web apps/web
RUN pnpm install --frozen-lockfile=false
RUN pnpm --filter @avd/shared-types --filter @avd/config --filter @avd/logger run build
RUN pnpm --filter @avd/api exec prisma generate --schema=prisma/schema.prisma
RUN pnpm --filter @avd/api run build
RUN pnpm --filter @avd/web run build

# --- runner ---
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
COPY --from=builder /repo/package.json ./
COPY --from=builder /repo/pnpm-workspace.yaml ./
COPY --from=builder /repo/packages packages
COPY --from=builder /repo/services services
COPY --from=builder /repo/apps/web/dist apps/web/dist
COPY --from=builder /repo/services/api/prisma services/api/prisma
RUN pnpm install --prod --frozen-lockfile=false

EXPOSE 4000
CMD ["node", "services/api/dist/main.js"]
