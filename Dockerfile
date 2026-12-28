FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/src ./src
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/package.json /app/next.config.ts /app/tsconfig.json ./
RUN mkdir /data && chown node /data
USER node
VOLUME /data
EXPOSE 3000
# node itself, not npx, so a stop request reaches the app and it can finish what it is doing
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
