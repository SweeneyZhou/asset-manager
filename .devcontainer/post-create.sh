#!/usr/bin/env bash
# 容器创建后只安装前端依赖；Node / Java 由 devcontainer features 提供，这里不安装运行时本身。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="${SCRIPT_DIR}/../frontend"

echo "==> 安装前端依赖（npm install）"
cd "${FRONTEND_DIR}"
npm install
echo "==> 前端依赖安装完成"
