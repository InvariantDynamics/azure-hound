FROM node:20-alpine
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages

RUN npm ci
RUN npm run build --workspace @threat-hound/web

EXPOSE 3000
CMD ["npm", "run", "start", "--workspace", "@threat-hound/web"]
