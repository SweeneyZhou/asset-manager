#!/usr/bin/env bash
# 容器创建后只安装前端依赖；Node / Java 由 devcontainer features 提供，这里不安装运行时本身。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
FRONTEND_DIR="${REPO_ROOT}/frontend"

# nocopy 命名卷首次创建时通常归 root 所有，先确保当前用户可写，否则 npm / mvn 会写不进去
echo "==> 处理命名卷目录权限"
for dir in "${FRONTEND_DIR}/node_modules" "${REPO_ROOT}/backend/target"; do
  sudo mkdir -p "${dir}"
  if [ "$(id -u)" -ne 0 ]; then
    sudo chown -R "$(id -u):$(id -g)" "${dir}"
  else
    echo "    当前已是 root，跳过 chown: ${dir}"
  fi
done

echo "==> 安装前端依赖（npm install）"
cd "${FRONTEND_DIR}"
npm install
echo "==> 前端依赖安装完成"
