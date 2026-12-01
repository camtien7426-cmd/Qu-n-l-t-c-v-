
@echo off
setlocal
title TaskFlow Launcher
color 0A

cd /d "%~dp0"

echo ==========================================
echo          TASKFLOW - START SYSTEM
echo ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed.
    goto :failed
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm is not installed.
    goto :failed
)

if not exist "server\.env" (
    echo [ERROR] Missing server\.env
    echo Please configure the database first.
    goto :failed
)

if not exist "server\node_modules" (
    echo [1/4] Installing backend dependencies...
    pushd server
    call npm ci
    if errorlevel 1 goto :failed
    popd
)

if not exist "client\node_modules" (
    echo [2/4] Installing frontend dependencies...
    pushd client
    call npm ci
    if errorlevel 1 goto :failed
    popd
)

echo [3/4] Generating Prisma Client...
pushd server
call npx prisma generate
if errorlevel 1 goto :failed
popd

echo [4/4] Starting TaskFlow...

start "TaskFlow Backend" /D "%~dp0server" cmd /k "npm run dev"

timeout /t 3 /nobreak >nul

start "TaskFlow Frontend" /D "%~dp0client" cmd /k "npm run dev -- --port 5173 --strictPort"

timeout /t 5 /nobreak >nul

start "" "http://localhost:5173"

echo.
echo ==========================================
echo Backend : http://localhost:5000
echo Frontend: http://localhost:5173
echo ==========================================
echo.
echo Keep backend and frontend windows open.
pause
exit /b 0

:failed
echo.
echo Startup failed. Please check the error above.
pause
exit /b 1
