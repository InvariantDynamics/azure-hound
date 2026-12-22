FROM node:20-alpine
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages

RUN npm ci
RUN npm run build

CMD ["node", "apps/discovery-scheduler/dist/index.js"]
