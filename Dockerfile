# Static FidesLayer documentation site image.
FROM node:22-alpine AS build
WORKDIR /src
ENV CI=true

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY . ./
RUN pnpm run build

# Track the maintained NGINX mainline Alpine image for operating-system security fixes.
FROM nginx:mainline-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 80
