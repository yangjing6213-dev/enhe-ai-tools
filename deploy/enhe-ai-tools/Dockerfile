FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY vendor/braces-3.0.4-enhe.0.tgz ./vendor/
RUN NODE_OPTIONS=--network-family-autoselection-attempt-timeout=5000 npm ci

FROM deps AS production-deps
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG APP_URL=https://www.enhe-tech.com.cn
ARG NEXT_PUBLIC_APP_URL=https://www.enhe-tech.com.cn
ENV APP_URL=$APP_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
# Separate writable Next.js artifacts from root-owned standalone code.
RUN NODE_OPTIONS=--max-old-space-size=2560 npm run build \
    && mv .next/standalone/.next .next/standalone-next

FROM node:24-alpine AS runner
WORKDIR /app
ARG RELEASE_REF=local
LABEL org.opencontainers.image.revision=$RELEASE_REF
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN sed -i 's#dl-cdn.alpinelinux.org#mirrors.aliyun.com#g' /etc/apk/repositories \
    && apk add --no-cache python3

# Normalize restrictive release modes on COPY. Recursive chmod/chown in a
# later layer would copy up the entire application, including node_modules.
COPY --from=production-deps --chmod=u=rwX,go=rX /app/node_modules ./node_modules
COPY --from=builder --chmod=644 /app/package.json /app/package-lock.json /app/tsconfig.json ./
COPY --from=builder --chmod=u=rwX,go=rX /app/public ./public
COPY --from=builder --chmod=u=rwX,go=rX /app/.next/standalone ./
COPY --from=builder --chown=node:node --chmod=u=rwX,go=rX /app/.next/standalone-next ./.next
COPY --from=builder --chown=node:node --chmod=u=rwX,go=rX /app/.next/static ./.next/static
COPY --from=builder --chmod=u=rwX,go=rX /app/prisma ./prisma
COPY --from=builder --chmod=u=rwX,go=rX /app/scripts ./scripts
COPY --from=builder --chmod=u=rwX,go=rX /app/src ./src
COPY --from=builder --chmod=u=rwX,go=rX /app/deploy/enhe-ai-tools/scripts ./deploy/enhe-ai-tools/scripts
COPY --from=builder --chmod=755 /app/deploy/enhe-ai-tools/scripts/app-entrypoint.sh ./app-entrypoint.sh
RUN mkdir -p /app/.next/cache /app/runtime /app/logs /app/public/uploads /app/private-uploads/forum-media \
    && chown node:node /app/.next /app/.next/cache /app/runtime /app/logs /app/public/uploads /app/private-uploads /app/private-uploads/forum-media

EXPOSE 3000
USER node
CMD ["./app-entrypoint.sh"]
