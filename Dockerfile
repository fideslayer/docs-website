# Static FidesLayer documentation site image.
FROM node:26-alpine AS build
WORKDIR /src
ENV CI=true

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Node 25 and later images no longer ship Corepack.
RUN npm install --global corepack && corepack enable && pnpm install --frozen-lockfile
COPY . ./
RUN pnpm run build

# Track the maintained NGINX mainline Alpine image for operating-system security fixes.
FROM nginx:mainline-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 80
