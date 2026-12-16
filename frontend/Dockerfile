# 前端镜像：Vite 构建 -> Nginx 静态托管；/api 反向代理由 deploy/nginx 配置挂载
FROM node:20-alpine AS build

WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# 允许在构建期指定 API 基础地址（默认走同源 /api，由 Nginx 转发）
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm run build

FROM nginx:1.27-alpine

COPY --from=build /build/dist /usr/share/nginx/html

EXPOSE 80
