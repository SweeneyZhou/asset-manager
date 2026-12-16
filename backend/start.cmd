@echo off
chcp 65001 >nul
rem 个人资产管理 - 后端启动脚本（Windows CMD）
rem 仅做环境检查，不安装任何环境；依赖已存在环境中的 java(17+) 与 mvn。
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================
echo   个人资产管理 - 后端启动
echo   工作目录: %CD%
echo ============================================
echo.

rem ---------------- 检查 Java ----------------
where java >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 java 命令，无法启动后端。
    echo.
    echo 安装提示:
    echo   1. 安装 JDK 17 或更高版本（推荐 Eclipse Temurin 17: https://adoptium.net/）
    echo   2. 安装时勾选 "Set JAVA_HOME variable" 与 "Add to PATH"
    echo   3. 重新打开命令行窗口，执行 java -version 确认可用后再双击本脚本
    echo.
    goto :fail
)

set "JAVA_VERSION="
for /f "tokens=3" %%v in ('java -version 2^>^&1 ^| findstr /i "version"') do (
    if not defined JAVA_VERSION set "JAVA_VERSION=%%~v"
)
if not defined JAVA_VERSION (
    echo [错误] 已找到 java，但无法读取版本号，请检查 JDK 安装是否完整。
    echo 安装提示: 重新安装 JDK 17+ 并确保 java -version 能正常输出。
    echo.
    goto :fail
)

set "JAVA_MAJOR="
for /f "tokens=1 delims=.-+_" %%a in ("!JAVA_VERSION!") do set "JAVA_MAJOR=%%a"
if "!JAVA_MAJOR!"=="1" (
    for /f "tokens=2 delims=.-+_" %%a in ("!JAVA_VERSION!") do set "JAVA_MAJOR=%%a"
)
set "JAVA_MAJOR_OK=!JAVA_MAJOR!"
for /f "delims=0123456789" %%a in ("!JAVA_MAJOR!") do set "JAVA_MAJOR_OK="
if not defined JAVA_MAJOR_OK (
    echo [错误] 无法解析 Java 版本号: !JAVA_VERSION!
    echo 安装提示: 请安装 JDK 17 或更高版本后重试。
    echo.
    goto :fail
)
if !JAVA_MAJOR! LSS 17 (
    echo [错误] 当前 Java 版本为 !JAVA_VERSION!，本项目需要 Java 17 或更高版本。
    echo.
    echo 安装提示:
    echo   1. 下载并安装 JDK 17+（推荐 Eclipse Temurin 17: https://adoptium.net/）
    echo   2. 确认 JAVA_HOME 指向新版本，且 PATH 中的 java 来自新版本
    echo   3. 重新打开命令行窗口，执行 java -version 确认后再双击本脚本
    echo.
    goto :fail
)
echo [检查通过] Java 版本 !JAVA_VERSION!

rem ---------------- 检查 Maven ----------------
where mvn >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 mvn 命令，无法启动后端。
    echo.
    echo 安装提示:
    echo   1. 下载 Apache Maven 3.9+（https://maven.apache.org/download.cgi）
    echo   2. 解压后把 bin 目录加入 PATH，并设置 MAVEN_HOME（或 M2_HOME）
    echo   3. 重新打开命令行窗口，执行 mvn -v 确认可用后再双击本脚本
    echo.
    goto :fail
)
set "MVN_LINE="
for /f "delims=" %%v in ('mvn -v 2^>^&1') do (
    if not defined MVN_LINE set "MVN_LINE=%%v"
)
if not defined MVN_LINE (
    echo [错误] 已找到 mvn，但执行 mvn -v 失败，请检查 Maven 安装与 JAVA_HOME。
    echo.
    goto :fail
)
echo [检查通过] !MVN_LINE!

rem ---------------- 运行 ----------------
echo.
echo 数据库与端口沿用环境变量（未设置时使用 application.yml 中的默认值）:
echo   DB_URL / DB_USERNAME / DB_PASSWORD / DB_POOL_SIZE
echo   SERVER_PORT / APP_AUTH_ENABLED / APP_AUTH_USERNAME / APP_AUTH_PASSWORD
echo 需要覆盖时，请先在本窗口执行 set 命令，例如:
echo   set DB_URL=jdbc:postgresql://localhost:5432/asset_manager
echo   set DB_USERNAME=asset
echo   set DB_PASSWORD=你的密码
echo 启动前请确认 PostgreSQL 已运行（库结构由 Flyway 自动迁移）。
echo.
rem 本地开发固定 dev profile：/api/health 返回中文详情（生产 compose 不设置）
set "SPRING_PROFILES_ACTIVE=dev"
echo 已设置 SPRING_PROFILES_ACTIVE=dev（/api/health 返回详情）。
echo.
echo 正在执行: mvn spring-boot:run （后端默认端口 8080）
echo 按 Ctrl+C 可停止服务。
echo.

call mvn spring-boot:run
set "RUN_CODE=!ERRORLEVEL!"
if not "!RUN_CODE!"=="0" (
    echo.
    echo [错误] 后端进程退出，退出码 !RUN_CODE!，请查看上方日志。
    goto :fail
)

echo.
echo 后端已停止。
endlocal & exit /b 0

:fail
echo.
echo 启动已中止：请按上面的提示处理后再重新双击 start.cmd。
pause
endlocal & exit /b 1
