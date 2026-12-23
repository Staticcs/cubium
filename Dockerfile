FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# "same" = the game connects back to the server that served it
RUN VITE_SERVER_URL=same npm run build
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY server server
COPY shared shared
COPY --from=build /app/dist dist
USER node
CMD ["node", "server/index.ts"]
