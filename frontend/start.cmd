@echo off
chcp 65001 >nul
rem 个人资产管理 - 前端启动脚本（Windows CMD）
rem 只检查 node(18+) 与 npm 是否可用，不安装 Node/npm 本身；
rem 首次启动或依赖清单变化时自动执行 npm install，安装成功后再启动 dev server。
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================
echo   个人资产管理 - 前端启动
echo   工作目录: %CD%
echo ============================================
echo.

rem ---------------- 检查 Node.js ----------------
where node >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 node 命令，无法启动前端。
    echo.
    echo 安装提示:
    echo   1. 安装 Node.js 18 或更高版本（推荐 LTS: https://nodejs.org/）
    echo   2. 安装时保持默认选项，确保勾选 "Add to PATH"
    echo   3. 重新打开命令行窗口，执行 node -v 确认可用后再双击本脚本
    echo.
    goto :fail
)

set "NODE_VERSION="
for /f "delims=" %%v in ('node -v 2^>nul') do (
    if not defined NODE_VERSION set "NODE_VERSION=%%v"
)
if not defined NODE_VERSION (
    echo [错误] 已找到 node，但无法读取版本号，请检查 Node.js 安装是否完整。
    echo 安装提示: 重新安装 Node.js 18+ 并确保 node -v 能正常输出。
    echo.
    goto :fail
)
set "NODE_VERSION=!NODE_VERSION:v=!"
set "NODE_VERSION=!NODE_VERSION:V=!"
set "NODE_MAJOR="
for /f "tokens=1 delims=.-+" %%a in ("!NODE_VERSION!") do set "NODE_MAJOR=%%a"
set "NODE_MAJOR_OK=!NODE_MAJOR!"
for /f "delims=0123456789" %%a in ("!NODE_MAJOR!") do set "NODE_MAJOR_OK="
if not defined NODE_MAJOR_OK (
    echo [错误] 无法解析 Node.js 版本号: !NODE_MAJOR!
    echo 安装提示: 请安装 Node.js 18 或更高版本后重试。
    echo.
    goto :fail
)
if !NODE_MAJOR! LSS 18 (
    echo [错误] 当前 Node.js 主版本为 !NODE_MAJOR!，本项目需要 Node.js 18 或更高版本。
    echo.
    echo 安装提示:
    echo   1. 下载并安装 Node.js 18+ LTS（https://nodejs.org/）
    echo   2. 安装后重新打开命令行窗口，执行 node -v 确认版本已切换
    echo   3. 若使用 nvm-windows，请执行 nvm use 18 后重试
    echo.
    goto :fail
)
echo [检查通过] Node.js 主版本 !NODE_MAJOR!

rem ---------------- 检查 npm ----------------
where npm >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 npm 命令，无法启动前端。
    echo.
    echo 安装提示:
    echo   1. npm 随 Node.js 一起安装，请重新安装 Node.js 18+（https://nodejs.org/）
    echo   2. 安装时勾选 "Add to PATH"，并确认 npm 未被手动删除
    echo   3. 重新打开命令行窗口，执行 npm -v 确认可用后再双击本脚本
    echo.
    goto :fail
)
set "NPM_VERSION="
for /f "delims=" %%v in ('npm -v 2^>^&1') do (
    if not defined NPM_VERSION set "NPM_VERSION=%%v"
)
if not defined NPM_VERSION (
    echo [错误] 已找到 npm，但执行 npm -v 失败，请检查 Node.js 安装与 PATH。
    echo.
    goto :fail
)
echo [检查通过] npm 版本 !NPM_VERSION!

rem ---------------- 检查依赖是否需要安装 ----------------
rem 触发安装：node_modules 缺失、缺少 vite，或依赖清单与上次安装快照不一致。
set "STATE_DIR=node_modules\.install-state"
set "NEED_INSTALL="
set "INSTALL_REASON="

if not exist "node_modules" (
    set "NEED_INSTALL=1"
    set "INSTALL_REASON=未找到 node_modules 目录"
)
if not exist "node_modules\vite" (
    set "NEED_INSTALL=1"
    if not defined INSTALL_REASON set "INSTALL_REASON=node_modules 中缺少 vite"
)
if exist "%STATE_DIR%\package.json" (
    fc /b "package.json" "%STATE_DIR%\package.json" >nul 2>nul
    if errorlevel 1 (
        set "NEED_INSTALL=1"
        if not defined INSTALL_REASON set "INSTALL_REASON=package.json 与上次安装快照不一致"
    )
) else (
    set "NEED_INSTALL=1"
    if not defined INSTALL_REASON set "INSTALL_REASON=未找到依赖安装快照"
)
if exist "package-lock.json" (
    if exist "%STATE_DIR%\package-lock.json" (
        fc /b "package-lock.json" "%STATE_DIR%\package-lock.json" >nul 2>nul
        if errorlevel 1 (
            set "NEED_INSTALL=1"
            if not defined INSTALL_REASON set "INSTALL_REASON=package-lock.json 与上次安装快照不一致"
        )
    ) else (
        set "NEED_INSTALL=1"
        if not defined INSTALL_REASON set "INSTALL_REASON=未找到依赖安装快照"
    )
)

if defined NEED_INSTALL (
    echo.
    echo [提示] 需要安装前端依赖，原因: !INSTALL_REASON!
    echo 正在执行: npm install
    echo.
    call npm install
    set "INSTALL_CODE=!ERRORLEVEL!"
    if not "!INSTALL_CODE!"=="0" (
        echo.
        echo [错误] npm install 执行失败，退出码 !INSTALL_CODE!，前端未启动。
        echo 处理建议:
        echo   1. 检查网络与 npm 源: npm config get registry
        echo   2. 在本目录手动执行 npm install，查看完整报错
        echo   3. 修复后重新双击 start.cmd
        echo.
        goto :fail
    )
    if not exist "node_modules\vite" (
        echo.
        echo [错误] npm install 已执行，但 node_modules 中仍缺少 vite，依赖可能不完整。
        echo 处理建议: 删除 node_modules 目录后重新双击 start.cmd。
        echo.
        goto :fail
    )
    if not exist "%STATE_DIR%" mkdir "%STATE_DIR%"
    copy /y "package.json" "%STATE_DIR%\package.json" >nul
    if exist "package-lock.json" (
        copy /y "package-lock.json" "%STATE_DIR%\package-lock.json" >nul
    ) else (
        if exist "%STATE_DIR%\package-lock.json" del /q "%STATE_DIR%\package-lock.json"
    )
    echo [完成] 依赖安装成功，安装快照已写入 !STATE_DIR!
)
if not defined NEED_INSTALL echo [检查通过] 前端依赖已安装，且与依赖清单一致

rem ---------------- 运行 ----------------
echo.
echo 后端地址与端口沿用现有配置（Vite 默认端口 5173，接口地址见 src/api/client.ts）。
echo 如需修改开发端口，请使用 Vite 参数或项目已有配置，本脚本不改写任何配置。
echo 后端默认地址: http://localhost:8080
echo.
echo 正在执行: npm run dev
echo 按 Ctrl+C 可停止服务。
echo.

call npm run dev
set "RUN_CODE=!ERRORLEVEL!"
if not "!RUN_CODE!"=="0" (
    echo.
    echo [错误] 前端进程退出，退出码 !RUN_CODE!，请查看上方日志。
    goto :fail
)

echo.
echo 前端已停止。
endlocal & exit /b 0

:fail
echo.
echo 启动已中止：请按上面的提示处理后再重新双击 start.cmd。
pause
endlocal & exit /b 1
