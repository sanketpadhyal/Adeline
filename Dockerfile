FROM node:22-alpine AS build

WORKDIR /app/adeline-web-play
COPY adeline-web-play/package.json adeline-web-play/package-lock.json ./
RUN npm ci
COPY adeline-web-play/ ./
ARG VITE_API_ORIGIN
ARG VITE_STREAM_API_ORIGIN=https://adeline-web-play.vercel.app
ENV VITE_API_ORIGIN=$VITE_API_ORIGIN
ENV VITE_STREAM_API_ORIGIN=$VITE_STREAM_API_ORIGIN
RUN npm run build

FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/adeline-web-play/dist ./dist
COPY --from=build /app/adeline-web-play/server.mjs ./server.mjs
CMD ["node", "server.mjs"]
