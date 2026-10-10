FROM node:20-alpine

RUN apk add --no-cache font-liberation

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY apps ./apps
COPY packages ./packages
COPY database ./database
COPY scripts ./scripts
RUN mkdir -p /data/robot-evidence /data/lab-reports /data/pmoc && chown -R node:node /data

ENV NODE_ENV=production
USER node
