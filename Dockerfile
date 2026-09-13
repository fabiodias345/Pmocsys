FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY apps ./apps
COPY packages ./packages
COPY database ./database
COPY scripts ./scripts

ENV NODE_ENV=production
USER node
