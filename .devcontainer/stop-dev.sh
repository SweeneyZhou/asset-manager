#!/usr/bin/env bash
# 停止由 start-dev.sh 拉起的后端与前端进程。
set -euo pipefail

LOG_DIR="/tmp/asset-manager"
BACKEND_PID_FILE="${LOG_DIR}/backend.pid"
FRONTEND_PID_FILE="${LOG_DIR}/frontend.pid"
STATUS_LOG="${LOG_DIR}/status.log"

log() {
  echo "[$(date '+%F %T')] $*" | tee -a "${STATUS_LOG}"
}

stop_one() {
  local name="$1" pid_file="$2" pattern="$3" pid=""

  if [ -f "${pid_file}" ]; then
    pid="$(cat "${pid_file}" 2>/dev/null || true)"
    if [ -n "${pid}" ] && kill -0 "${pid}" 2>/dev/null; then
      log "停止${name}（pid ${pid}）"
      pkill -TERM -P "${pid}" 2>/dev/null || true
      kill -TERM "${pid}" 2>/dev/null || true
      for _ in $(seq 1 15); do
        kill -0 "${pid}" 2>/dev/null || break
        sleep 1
      done
      if kill -0 "${pid}" 2>/dev/null; then
        log "${name}未在 15s 内退出，强制结束"
        pkill -KILL -P "${pid}" 2>/dev/null || true
        kill -KILL "${pid}" 2>/dev/null || true
      fi
    fi
    rm -f "${pid_file}"
  fi

  # 兜底清理子进程（mvn 会再 fork java，npm 会 fork node）
  if pgrep -f "${pattern}" >/dev/null 2>&1; then
    log "清理${name}残留进程：${pattern}"
    pkill -TERM -f "${pattern}" 2>/dev/null || true
    sleep 2
    pkill -KILL -f "${pattern}" 2>/dev/null || true
  fi
}

mkdir -p "${LOG_DIR}"
stop_one "后端" "${BACKEND_PID_FILE}" "spring-boot:run"
stop_one "前端" "${FRONTEND_PID_FILE}" "vite --host 0.0.0.0"
log "已停止（重新启动：bash .devcontainer/start-dev.sh）"
