FROM node:20-alpine
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages

RUN npm ci
RUN npm run build --workspace @azure-inventory/web

EXPOSE 3000
CMD ["npm", "run", "start", "--workspace", "@azure-inventory/web"]
