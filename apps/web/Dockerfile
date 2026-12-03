# Build context is the monorepo root: docker build -f apps/web/Dockerfile .
FROM oven/bun:1-alpine AS base
RUN apk add --no-cache libc6-compat

# 1. Prune the monorepo down to what @stariva/web actually needs
FROM base AS pruner
WORKDIR /repo
RUN bun add -g turbo
COPY . .
RUN turbo prune @stariva/web --docker

# 2. Install deps from the pruned lockfile, then build with the full pruned source
FROM base AS builder
WORKDIR /repo
RUN apk add --no-cache python3 make g++
COPY --from=pruner /repo/out/json/ .
RUN bun install --frozen-lockfile
COPY --from=pruner /repo/out/full/ .
COPY .env.example .env
ENV NEXT_PUBLIC_SITE_URL=https://stariva.ru
ENV APP_URL=https://stariva.ru
ENV NEXT_PUBLIC_APP_URL=https://stariva.ru
ENV NEXT_PUBLIC_YANDEX_MAPS_API_KEY=814c36f0-1a32-47af-b51d-8f197d5f2981
ENV NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=phc_kCRjCvwxBW8Wrfav8gBsxeT6fswrCVFASUsMY5d34Swb
ENV NEXT_PUBLIC_ROBOKASSA_ENABLED=true
# Идентификатор выкладки для защиты от рассинхрона версий при rolling update:
# клиент со старой страницей после выкатки перезагрузится целиком.
ARG DEPLOYMENT_ID=dev
ENV NEXT_DEPLOYMENT_ID=$DEPLOYMENT_ID
# POSTGRES_URL нужен только на время static prerender. BuildKit secret не
# попадает ни в слои образа, ни в cache metadata; без него сборка обязана упасть,
# а не запечатать «Каталог временно недоступен» в ISR-страницы.
RUN --mount=type=secret,id=postgres_url \
    test -s /run/secrets/postgres_url && \
    POSTGRES_URL="$(cat /run/secrets/postgres_url)" bun run build --filter=@stariva/web

# 3. Minimal runtime image, just the Next.js standalone output
FROM base AS runner
WORKDIR /app
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001 -G nodejs
# api.ozon.ru отдаёт сертификат нац. УЦ Минцифры (Russian Trusted CA), которого
# нет в стандартном хранилище Mozilla — без него fetch падает с
# "unable to get local issuer certificate". Bun уважает NODE_EXTRA_CA_CERTS
COPY apps/web/certs/russian-trusted-ca.pem /etc/ssl/russian-trusted-ca.pem
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/russian-trusted-ca.pem
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/public ./apps/web/public
USER nextjs
ARG DEPLOYMENT_ID=dev
ENV NEXT_DEPLOYMENT_ID=$DEPLOYMENT_ID
ENV NODE_ENV=production
ENV NEXT_PUBLIC_SITE_URL=https://stariva.ru
ENV APP_URL=https://stariva.ru
ENV NEXT_PUBLIC_APP_URL=https://stariva.ru
ENV NEXT_PUBLIC_YANDEX_MAPS_API_KEY=814c36f0-1a32-47af-b51d-8f197d5f2981
ENV NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=phc_kCRjCvwxBW8Wrfav8gBsxeT6fswrCVFASUsMY5d34Swb
ENV PORT=3000
EXPOSE 3000
# --smol: bun чаще запускает GC — без этого RSS держится у лимита пода
CMD ["bun", "--smol", "apps/web/server.js"]
