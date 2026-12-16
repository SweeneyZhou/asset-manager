#!/usr/bin/env bash
# 容器启动后自动拉起后端与前端。脚本自身很快返回，就绪等待在后台完成，不阻塞 postStartCommand。
# 数据库由 docker compose 的 db 服务 + 健康检查负责，这里不判断 pg_isready。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKEND_DIR="${REPO_ROOT}/backend"
FRONTEND_DIR="${REPO_ROOT}/frontend"

LOG_DIR="/tmp/asset-manager"
BACKEND_LOG="${LOG_DIR}/backend.log"
FRONTEND_LOG="${LOG_DIR}/frontend.log"
STATUS_LOG="${LOG_DIR}/status.log"
BACKEND_PID_FILE="${LOG_DIR}/backend.pid"
FRONTEND_PID_FILE="${LOG_DIR}/frontend.pid"

BACKEND_HEALTH_URL="http://127.0.0.1:8080/actuator/health"
FRONTEND_URL="http://127.0.0.1:8000/"

log() {
  echo "[$(date '+%F %T')] $*" | tee -a "${STATUS_LOG}"
}

port_open() {
  local port="$1"
  (exec 3<>"/dev/tcp/127.0.0.1/${port}") >/dev/null 2>&1
}

backend_ready() {
  curl -fsS --max-time 2 "${BACKEND_HEALTH_URL}" >/dev/null 2>&1
}

frontend_ready() {
  curl -fsS --max-time 2 "${FRONTEND_URL}" >/dev/null 2>&1
}

pid_alive() {
  local file="$1" pid
  [ -f "${file}" ] || return 1
  pid="$(cat "${file}" 2>/dev/null || true)"
  [ -n "${pid}" ] && kill -0 "${pid}" 2>/dev/null
}

wait_ready() {
  local label="$1" timeout="$2" checker="$3" waited=0
  while [ "${waited}" -lt "${timeout}" ]; do
    if "${checker}"; then
      log "${label} 就绪（等待 ${waited}s）"
      return 0
    fi
    sleep 2
    waited=$((waited + 2))
  done
  log "${label} 在 ${timeout}s 内未就绪，请查看 ${LOG_DIR} 下的日志"
  return 1
}

wait_all() {
  # 首次 mvn spring-boot:run 要下载依赖，给到 10 分钟
  wait_ready "后端 ${BACKEND_HEALTH_URL}" 600 backend_ready || true
  wait_ready "前端 ${FRONTEND_URL}" 120 frontend_ready || true
  log "自动启动流程结束（停止：bash .devcontainer/stop-dev.sh）"
}

mkdir -p "${LOG_DIR}"

if [ "${1:-}" = "--wait" ]; then
  wait_all
  exit 0
fi

: > "${STATUS_LOG}"
log "检查本地开发进程（仓库：${REPO_ROOT}）"

if backend_ready; then
  log "后端已在运行（${BACKEND_HEALTH_URL} 可访问），跳过启动"
elif pid_alive "${BACKEND_PID_FILE}"; then
  log "后端进程已存在（pid $(cat "${BACKEND_PID_FILE}")），跳过启动"
elif port_open 8080; then
  log "8080 已被其他进程占用且健康检查未通过，跳过启动，请手动确认"
else
  ( cd "${BACKEND_DIR}" && nohup mvn spring-boot:run > "${BACKEND_LOG}" 2>&1 & echo $! > "${BACKEND_PID_FILE}" )
  log "后端启动中（pid $(cat "${BACKEND_PID_FILE}")，日志 ${BACKEND_LOG}）"
fi

if frontend_ready; then
  log "前端已在运行（${FRONTEND_URL} 可访问），跳过启动"
elif pid_alive "${FRONTEND_PID_FILE}"; then
  log "前端进程已存在（pid $(cat "${FRONTEND_PID_FILE}")），跳过启动"
elif port_open 8000; then
  log "8000 已被其他进程占用且页面不可访问，跳过启动，请手动确认"
else
  ( cd "${FRONTEND_DIR}" && nohup npm run dev -- --host 0.0.0.0 > "${FRONTEND_LOG}" 2>&1 & echo $! > "${FRONTEND_PID_FILE}" )
  log "前端启动中（pid $(cat "${FRONTEND_PID_FILE}")，日志 ${FRONTEND_LOG}）"
fi

# 就绪等待放到后台，避免 postStartCommand 阻塞
nohup bash "${SCRIPT_DIR}/start-dev.sh" --wait >/dev/null 2>&1 &
log "已在后台等待服务就绪，状态写入 ${STATUS_LOG}"
